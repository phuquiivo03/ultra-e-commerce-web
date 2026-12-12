"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { Icon } from "@/components/ui/icon";
import type { Permission } from "@/lib/auth/permissions";
import { orderStatusLabels } from "@/lib/orders";
import { currency } from "@/lib/format";
import {
  cancellationAllowed,
  methodLabels,
  nextSteps,
  operationBlock,
  paymentLabels,
  type OrderRow,
} from "@/lib/admin/orders/model";
import { copyOrderReference, orderPost } from "./shared";
import { ShipmentFields, shipmentPayload } from "./shipment";

const compactStepLabels: Record<string, string> = {
  confirm: "Xác nhận",
  pack: "Đóng gói",
  ship: "Bàn giao",
  complete: "Hoàn thành",
};

function OrderOverflowMenu({
  code,
  detailHref,
  busy,
  canPay,
  canCancel,
  onAction,
  onCopy,
}: {
  code: string;
  detailHref: string;
  busy: boolean;
  canPay: boolean;
  canCancel: boolean;
  onAction: (action: string) => void;
  onCopy: () => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusLast = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const dismiss = () => {
    menu.current?.hidePopover();
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!isOpen) return;
    const dismissOnMove = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target))
        return;
      menu.current?.hidePopover();
    };
    window.addEventListener("resize", dismissOnMove);
    window.addEventListener("scroll", dismissOnMove, true);
    return () => {
      window.removeEventListener("resize", dismissOnMove);
      window.removeEventListener("scroll", dismissOnMove, true);
    };
  }, [isOpen]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="admin-button admin-button--quiet oms-overflow-trigger"
        aria-label={`Thao tác cho đơn ${code}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={id}
        popoverTarget={id}
        disabled={busy}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            focusLast.current = event.key === "ArrowUp";
            menu.current?.showPopover();
          }
        }}
      >
        <Icon name="ellipsis" size={16} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        className="oms-order-menu"
        aria-label={`Thao tác cho đơn ${code}`}
        onBeforeToggle={(event) => {
          if (event.newState !== "open" || !trigger.current || !menu.current)
            return;
          const bounds = trigger.current.getBoundingClientRect();
          const panel = menu.current;
          // Measure while closed so the first painted frame fits the viewport.
          panel.style.display = "block";
          panel.style.left = `${Math.max(8, Math.min(bounds.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8))}px`;
          panel.style.top = `${Math.max(8, bounds.bottom + panel.offsetHeight + 8 > window.innerHeight ? bounds.top - panel.offsetHeight - 4 : bounds.bottom + 4)}px`;
          panel.style.removeProperty("display");
        }}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setIsOpen(opened);
          if (!opened || !menu.current) return;
          const items =
            menu.current.querySelectorAll<HTMLElement>("[role=menuitem]");
          items[focusLast.current ? items.length - 1 : 0]?.focus();
          focusLast.current = false;
        }}
        onKeyDown={(event) => {
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              "[role=menuitem]",
            ),
          );
          const current = items.indexOf(document.activeElement as HTMLElement);
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? items.length - 1
                  : (current +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      items.length) %
                    items.length;
            items[next]?.focus();
          } else if (event.key === "Escape") {
            event.preventDefault();
            dismiss();
          } else if (event.key === "Tab") {
            requestAnimationFrame(() => menu.current?.hidePopover());
          }
        }}
      >
        <Link
          prefetch={false}
          role="menuitem"
          href={detailHref}
          onClick={dismiss}
        >
          Xem chi tiết
        </Link>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            dismiss();
            onCopy();
          }}
        >
          Sao chép mã đơn hàng
        </button>
        {canPay ? (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              dismiss();
              onAction("payment");
            }}
          >
            Xác nhận thanh toán
          </button>
        ) : null}
        {canCancel ? (
          <>
            <div role="separator" />
            <button
              type="button"
              role="menuitem"
              className="oms-danger"
              onClick={() => {
                dismiss();
                onAction("cancel");
              }}
            >
              Hủy đơn hàng
            </button>
          </>
        ) : null}
      </div>
    </>
  );
}

type ActionOrder = Pick<
  OrderRow,
  | "id"
  | "lookup_code"
  | "status"
  | "payment_method"
  | "payment_status"
  | "total"
  | "version"
  | "inventory_status"
  | "payment_reference"
  | "payment_reported_at"
  | "payment_bank_snapshot"
> & {
  packed_at?: string | null;
  customer_name?: string;
  phone?: string;
  address?: string;
  shipping_name?: string | null;
};
export function OrderActions({
  order,
  capabilities,
  compact = false,
  detailHref,
  onSuccess,
}: {
  order: ActionOrder;
  capabilities: Partial<Record<Permission, boolean>>;
  compact?: boolean;
  detailHref?: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const step = nextSteps[order.status];
  const combined =
    order.status === "new" &&
    order.payment_method === "bank_transfer" &&
    order.payment_status === "pending";
  const canCombine =
    combined &&
    capabilities["orders.payment.manage"] &&
    capabilities["orders.confirm"] &&
    order.inventory_status === "deducted";
  const paymentDialog =
    dialog === "payment" || dialog === "confirm_bank_transfer";
  const blocked =
    operationBlock(order) ??
    (!compact && order.status === "packing" && !order.packed_at
      ? "Hoàn tất kiểm hàng và đóng gói trước khi bàn giao."
      : null);
  const canCancel = Boolean(
    capabilities["orders.cancel"] && cancellationAllowed(order),
  );
  const canPay = Boolean(
    capabilities["orders.payment.manage"] &&
    order.payment_status !== "paid" &&
    order.status !== "cancelled" &&
    (!combined || capabilities["orders.confirm"]) &&
    (order.payment_method === "bank_transfer" ||
      (order.payment_method === "cod" && order.status === "delivered")),
  );
  useEffect(() => {
    if (dialog) ref.current?.showModal();
    else ref.current?.close();
  }, [dialog]);
  const open = (value: string) => {
    setError("");
    setMessage("");
    setDialog(
      value === "payment" && combined ? "confirm_bank_transfer" : value,
    );
  };
  const close = () => {
    if (!submitting.current) setDialog(null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialog || submitting.current) return;
    const data = new FormData(event.currentTarget);
    const payload = paymentDialog
      ? {
          amount: Number(data.get("amount")),
          reference: String(data.get("reference") ?? ""),
          note: String(data.get("note") ?? ""),
          transactionAt: data.get("transactionAt")
            ? new Date(String(data.get("transactionAt"))).toISOString()
            : null,
          verified: data.get("verified") === "on",
        }
      : dialog === "cancel"
        ? {
            reason: String(data.get("reason") ?? "").trim(),
            fundsChecked: data.get("fundsChecked") === "on",
          }
        : dialog === "ship"
          ? shipmentPayload(data)
          : {};
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await orderPost({
        id: order.id,
        version: order.version,
        action: dialog,
        payload,
      });
      setDialog(null);
      setMessage(
        paymentDialog
          ? "Đã xác nhận thanh toán và cập nhật đơn hàng."
          : dialog === "cancel"
            ? "Đã hủy đơn và khôi phục tồn kho."
            : "Đã cập nhật trạng thái đơn hàng.",
      );
      router.refresh();
      onSuccess?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể xử lý đơn hàng.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const title =
    dialog === "confirm_bank_transfer"
      ? "Xác nhận thanh toán & đơn hàng"
      : dialog === "payment"
        ? "Xác nhận tiền thực nhận"
        : dialog === "cancel"
          ? "Hủy đơn hàng"
          : (step?.label ?? "Xác nhận thao tác");
  const paidCancellationBlocked =
    !compact &&
    capabilities["orders.cancel"] &&
    order.payment_status === "paid" &&
    ["new", "confirmed", "packing"].includes(order.status);
  if (
    !compact &&
    !(step && capabilities[step.permission]) &&
    !(!compact && (canPay || canCancel)) &&
    !paidCancellationBlocked &&
    !message
  )
    return null;
  return (
    <div
      className={compact ? "oms-actions oms-actions--compact" : "oms-actions"}
      onClick={compact ? (event) => event.stopPropagation() : undefined}
    >
      {step &&
      capabilities[step.permission] &&
      (step.action !== "ship" || capabilities["orders.shipments.manage"]) ? (
        <button
          className={
            compact ? "admin-button admin-button--quiet" : "admin-button"
          }
          type="button"
          disabled={busy || (combined ? !canCombine : Boolean(blocked))}
          title={
            canCombine
              ? "Xác nhận thanh toán & đơn hàng"
              : (blocked ?? undefined)
          }
          onClick={() =>
            compact && step.action === "ship"
              ? router.push(detailHref ?? `/admin/orders/${order.id}`)
              : open(canCombine ? "confirm_bank_transfer" : step.action)
          }
        >
          {compact
            ? step.action === "ship"
              ? "Kiểm hàng"
              : (compactStepLabels[step.action] ?? step.label)
            : combined
              ? "Xác nhận thanh toán & đơn hàng"
              : step.label}
        </button>
      ) : null}
      {compact ? (
        <OrderOverflowMenu
          code={order.lookup_code}
          detailHref={detailHref ?? `/admin/orders/${order.id}`}
          busy={busy}
          canPay={canPay}
          canCancel={canCancel}
          onAction={open}
          onCopy={async () =>
            setMessage(await copyOrderReference(order.lookup_code))
          }
        />
      ) : null}
      {!compact && canPay && !combined ? (
        <button
          className="admin-button admin-button--quiet"
          type="button"
          disabled={busy}
          onClick={() => open("payment")}
        >
          {order.payment_method === "cod"
            ? "Xác nhận đã thu COD"
            : "Xác nhận chuyển khoản"}
        </button>
      ) : null}
      {!compact && canCancel ? (
        <button
          className="admin-button admin-button--quiet oms-danger"
          type="button"
          disabled={busy}
          onClick={() => open("cancel")}
        >
          Hủy đơn hàng
        </button>
      ) : null}
      {!compact && blocked && step && !canCombine ? (
        <p className="oms-notice">{blocked}</p>
      ) : null}
      {paidCancellationBlocked ? (
        <p className="oms-muted">
          Đơn đã thanh toán: chưa hỗ trợ hủy vì chưa có quy trình hoàn tiền.
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          className={compact ? "visually-hidden" : "oms-success"}
        >
          {message}
        </p>
      ) : null}
      <dialog
        ref={ref}
        className="oms-dialog"
        onCancel={(event) => {
          if (busy) event.preventDefault();
          else close();
        }}
        onClose={close}
        aria-labelledby={`oms-action-title-${order.id}`}
      >
        {dialog ? (
          <form onSubmit={submit}>
            <h2 id={`oms-action-title-${order.id}`}>{title}</h2>
            <p className="oms-code">{order.lookup_code}</p>
            <dl className="oms-definition">
              <div>
                <dt>Trạng thái đơn</dt>
                <dd>{orderStatusLabels[order.status]}</dd>
              </div>
              <div>
                <dt>Thanh toán</dt>
                <dd>{paymentLabels[order.payment_status]}</dd>
              </div>
              <div>
                <dt>Tổng đơn hàng</dt>
                <dd>{currency.format(order.total)}</dd>
              </div>
            </dl>
            {paymentDialog ? (
              <>
                <p>
                  {methodLabels[order.payment_method]}. Chỉ xác nhận sau khi
                  kiểm tra đã nhận đủ tiền thực tế.
                </p>
                {order.customer_name ? (
                  <p>Khách hàng: {order.customer_name}</p>
                ) : null}
                <p>
                  Nội dung chuyển khoản:{" "}
                  {order.payment_reference ?? "Đơn lịch sử chưa được cấp"}
                </p>
                {order.payment_bank_snapshot ? (
                  <p>
                    Tài khoản nhận: {order.payment_bank_snapshot.bankName} ·{" "}
                    {order.payment_bank_snapshot.accountNumber} ·{" "}
                    {order.payment_bank_snapshot.accountName}
                  </p>
                ) : (
                  <p>
                    Đơn lịch sử: đối chiếu tài khoản nhận thực tế trước khi xác
                    nhận.
                  </p>
                )}
                {order.payment_reported_at ? (
                  <p>
                    Khách đã báo chuyển khoản:{" "}
                    {new Date(order.payment_reported_at).toLocaleString(
                      "vi-VN",
                      { timeZone: "Asia/Ho_Chi_Minh" },
                    )}
                  </p>
                ) : null}
                <p>
                  Ảnh giao dịch qua Zalo chỉ là thông tin hỗ trợ. Cần kiểm tra
                  khoản ghi có thực tế tại ngân hàng.
                </p>
                <label className="admin-field">
                  Số tiền thực nhận (₫)
                  <input
                    type="number"
                    name="amount"
                    min="0"
                    step="1"
                    required
                    autoFocus
                  />
                </label>
                {order.payment_method === "bank_transfer" ? (
                  <label className="admin-field">
                    Mã giao dịch ngân hàng
                    <input
                      name="reference"
                      required
                      maxLength={160}
                      autoComplete="off"
                    />
                    <small>
                      Đối chiếu với giao dịch ghi có vào tài khoản nhận tiền của
                      cửa hàng.
                    </small>
                  </label>
                ) : null}
                {order.payment_method === "bank_transfer" ? (
                  <label className="admin-field">
                    Thời điểm giao dịch thực tế (tùy chọn)
                    <input name="transactionAt" type="datetime-local" />
                  </label>
                ) : null}
                <label className="admin-field">
                  Ghi chú xác minh (tùy chọn)
                  <textarea name="note" rows={3} maxLength={2000} />
                </label>
                <label className="oms-check">
                  <input type="checkbox" name="verified" required />
                  {order.payment_method === "bank_transfer"
                    ? "Tôi đã kiểm tra giao dịch thực nhận tại BIDV và xác nhận khoản tiền thuộc đơn hàng này."
                    : "Tôi đã kiểm tra và xác nhận đã nhận đủ số tiền trên."}
                </label>
                {order.payment_method === "cod" ? (
                  <p className="oms-muted">
                    Xác nhận khách đã thanh toán COD. Đối soát tiền hãng vận
                    chuyển chuyển về chưa được hỗ trợ.
                  </p>
                ) : null}
              </>
            ) : dialog === "cancel" ? (
              <>
                <p>
                  Thao tác sẽ dừng xử lý đơn và hoàn lại số lượng đã trừ vào tồn
                  kho. Không thể khôi phục trạng thái đơn sau khi hủy.
                </p>
                {order.payment_reported_at ? (
                  <>
                    <p className="oms-notice">
                      Khách đã báo chuyển khoản. Kiểm tra khoản tiền thực nhận
                      trước khi hủy; tiền đến sau khi hủy cần đối soát thủ công.
                    </p>
                    <label className="oms-check">
                      <input type="checkbox" name="fundsChecked" required />
                      Tôi đã kiểm tra tài khoản ngân hàng trước khi hủy đơn.
                    </label>
                  </>
                ) : null}
                <label className="admin-field">
                  Lý do hủy đơn hàng
                  <textarea
                    name="reason"
                    required
                    minLength={1}
                    maxLength={1000}
                    rows={4}
                    autoFocus
                  />
                </label>
              </>
            ) : (
              <>
                <p>
                  {dialog === "ship"
                    ? "Xác nhận bạn đã trực tiếp bàn giao kiện hàng cho đơn vị vận chuyển. Đây là thao tác xác nhận thủ công của nhân viên."
                    : dialog === "complete"
                      ? "Xác nhận đơn đã được giao thực tế. Tiền COD cần được kiểm tra và xác nhận riêng."
                      : "Xác nhận chuyển đơn hàng sang bước xử lý tiếp theo."}
                </p>
              </>
            )}
            {dialog === "ship" ? (
              <>
                <p>
                  <strong>{order.lookup_code}</strong>
                  <br />
                  Đóng gói: {order.packed_at ? "Đã đóng gói" : "Chưa hoàn tất"}
                  <br />
                  {order.customer_name} · {order.phone}
                  <br />
                  {order.address}
                  <br />
                  Phương thức: {order.shipping_name ?? "Chưa ghi nhận"}
                </p>
                <ShipmentFields />
              </>
            ) : null}
            {error ? (
              <p role="alert" className="oms-error">
                {error}
              </p>
            ) : null}
            <div className="oms-dialog-actions">
              <button
                className="admin-button admin-button--quiet"
                type="button"
                disabled={busy}
                onClick={close}
              >
                {dialog === "cancel" ? "Giữ đơn hàng" : "Đóng"}
              </button>
              <button type="submit" className="admin-button" disabled={busy}>
                {busy
                  ? "Đang xử lý…"
                  : dialog === "cancel"
                    ? "Xác nhận hủy"
                    : paymentDialog
                      ? "Xác nhận đã nhận tiền"
                      : "Xác nhận"}
              </button>
            </div>
            {error ? (
              <button
                className="oms-text-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  close();
                  router.refresh();
                  onSuccess?.();
                }}
              >
                Tải lại dữ liệu đơn hàng
              </button>
            ) : null}
          </form>
        ) : null}
      </dialog>
    </div>
  );
}
