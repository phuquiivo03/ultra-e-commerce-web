"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
import { orderPost } from "./shared";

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
>;
export function OrderActions({
  order,
  capabilities,
  compact = false,
  onSuccess,
}: {
  order: ActionOrder;
  capabilities: Partial<Record<Permission, boolean>>;
  compact?: boolean;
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
  const blocked = operationBlock(order);
  const canCancel = Boolean(
    capabilities["orders.cancel"] && cancellationAllowed(order),
  );
  const canPay = Boolean(
    capabilities["orders.payment.manage"] &&
    order.payment_status !== "paid" &&
    order.status !== "cancelled" &&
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
    setDialog(value);
  };
  const close = () => {
    if (!submitting.current) setDialog(null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialog || submitting.current) return;
    const data = new FormData(event.currentTarget);
    const payload =
      dialog === "payment"
        ? {
            amount: Number(data.get("amount")),
            reference: String(data.get("reference") ?? ""),
            note: String(data.get("note") ?? ""),
            verified: data.get("verified") === "on",
          }
        : dialog === "cancel"
          ? { reason: String(data.get("reason") ?? "").trim() }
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
        dialog === "payment"
          ? "Đã xác nhận thanh toán."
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
    dialog === "payment"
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
    !(step && capabilities[step.permission]) &&
    !(!compact && (canPay || canCancel)) &&
    !paidCancellationBlocked &&
    !message
  )
    return null;
  return (
    <div
      className={compact ? "oms-actions oms-actions--compact" : "oms-actions"}
    >
      {step && capabilities[step.permission] ? (
        <button
          className="admin-button"
          type="button"
          disabled={busy || Boolean(blocked)}
          title={blocked ?? undefined}
          onClick={() => open(step.action)}
        >
          {step.label}
        </button>
      ) : null}
      {!compact && canPay ? (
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
      {!compact && blocked && step ? (
        <p className="oms-notice">{blocked}</p>
      ) : null}
      {paidCancellationBlocked ? (
        <p className="oms-muted">
          Đơn đã thanh toán: chưa hỗ trợ hủy vì chưa có quy trình hoàn tiền.
        </p>
      ) : null}
      {message ? (
        <p role="status" className="oms-success">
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
            {dialog === "payment" ? (
              <>
                <p>
                  {methodLabels[order.payment_method]}. Chỉ xác nhận sau khi
                  kiểm tra đã nhận đủ tiền thực tế.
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
                <label className="admin-field">
                  Ghi chú xác minh (tùy chọn)
                  <textarea name="note" rows={3} maxLength={2000} />
                </label>
                <label className="oms-check">
                  <input type="checkbox" name="verified" required />
                  Tôi đã kiểm tra và xác nhận đã nhận đủ số tiền trên.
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
                    : dialog === "payment"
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
