"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderDetail } from "@/lib/admin/orders/model";
import type {
  OrderOperations,
  PackingCheck,
} from "@/lib/admin/orders/operations";
import { OrderItemImage } from "@/components/shopping/order-item-image";
import { orderPost } from "./shared";
import { OperationDialog } from "./operation-dialog";

const discrepancyLabels: Record<string, string> = {
  quantity: "Thiếu số lượng",
  component: "Sai linh kiện",
  variant: "Sai biến thể",
  damaged: "Linh kiện bị hỏng",
  other: "Khác",
};
function PackingItem({
  item,
  check,
  disabled,
  readOnly,
  onSave,
  onIssue,
}: {
  item: OrderDetail["items"][number];
  check: PackingCheck;
  disabled: boolean;
  readOnly: boolean;
  onSave: (quantity: number) => void;
  onIssue: (resolve: boolean) => void;
}) {
  const [quantity, setQuantity] = useState(String(check.checked_quantity));
  const complete =
    check.checked_quantity === item.quantity && !check.discrepancy_type;
  return (
    <li
      className={`oms-packing-item ${complete ? "is-complete" : "is-incomplete"}`}
    >
      <div className="oms-item-image">
        <OrderItemImage src={item.image ?? undefined} alt={item.product_name} />
      </div>
      <div className="oms-packing-copy">
        <strong>{item.product_name}</strong>
        <small>
          SKU: {item.sku_snapshot ?? "Chưa ghi nhận"}
          {item.variant_name ? ` · ${item.variant_name}` : ""}
        </small>
        <span>
          Đã kiểm tra: {check.checked_quantity} / {item.quantity} ·{" "}
          {complete ? "Đủ hàng" : "Chưa hoàn tất"}
        </span>
        {check.discrepancy_type ? (
          <p className="oms-error">
            {discrepancyLabels[check.discrepancy_type]}:{" "}
            {check.discrepancy_note}
          </p>
        ) : null}
        {!readOnly ? (
          <form
            className="oms-quantity-controls"
            onSubmit={(e) => {
              e.preventDefault();
              onSave(Number(quantity));
            }}
          >
            <button
              className="admin-button admin-button--quiet"
              type="button"
              aria-label={`Giảm số lượng kiểm tra ${item.product_name}`}
              disabled={disabled || check.checked_quantity === 0}
              onClick={() => onSave(check.checked_quantity - 1)}
            >
              −
            </button>
            <label>
              <span className="visually-hidden">
                Số lượng kiểm tra {item.product_name}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={item.quantity}
                step={1}
                required
                disabled={disabled}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </label>
            <button
              className="admin-button admin-button--quiet"
              type="button"
              aria-label={`Tăng số lượng kiểm tra ${item.product_name}`}
              disabled={disabled || check.checked_quantity === item.quantity}
              onClick={() => onSave(check.checked_quantity + 1)}
            >
              +
            </button>
            <button
              className="admin-button admin-button--quiet"
              type="submit"
              disabled={disabled || Number(quantity) === check.checked_quantity}
            >
              Lưu số lượng
            </button>
            <button
              className="oms-text-button"
              type="button"
              disabled={disabled || check.checked_quantity === item.quantity}
              onClick={() => onSave(item.quantity)}
            >
              Đủ hàng
            </button>
            <button
              className="oms-text-button"
              type="button"
              disabled={disabled}
              onClick={() => onIssue(Boolean(check.discrepancy_type))}
            >
              {check.discrepancy_type
                ? "Giải quyết sai lệch"
                : "Báo thiếu hàng"}
            </button>
          </form>
        ) : null}
      </div>
    </li>
  );
}
export function PackingChecklist({
  order,
  operations,
  canManage,
  canReopen,
}: {
  order: OrderDetail;
  operations: OrderOperations;
  canManage: boolean;
  canReopen: boolean;
}) {
  const router = useRouter();
  const [checks, setChecks] = useState(operations.checks);
  const [version, setVersion] = useState(order.version);
  const [packed, setPacked] = useState(operations.packed_at);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dialog, setDialog] = useState<{
    action: string;
    check?: PackingCheck;
  } | null>(null);
  const lock = useRef(false);
  const completed = checks.filter(
    (c) =>
      c.checked_quantity ===
        order.items.find((i) => i.id === c.order_item_id)?.quantity &&
      !c.discrepancy_type,
  ).length;
  const total = order.items.length;
  async function mutate(
    action: string,
    payload: Record<string, unknown>,
    check?: PackingCheck,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await orderPost<{ version: number; checkVersion: number }>(
        {
          id: order.id,
          version,
          action,
          payload: {
            ...payload,
            ...(check
              ? { itemId: check.order_item_id, checkVersion: check.version }
              : {}),
          },
        },
      );
      setVersion(result.version);
      if (check)
        setChecks((prev) =>
          prev.map((c) =>
            c.order_item_id === check.order_item_id
              ? {
                  ...c,
                  version: result.checkVersion,
                  ...(action === "check"
                    ? { checked_quantity: Number(payload.quantity) }
                    : action === "resolve"
                      ? { discrepancy_type: null, discrepancy_note: null }
                      : {
                          discrepancy_type: String(payload.type),
                          discrepancy_note: String(payload.note),
                        }),
                }
              : c,
          ),
        );
      if (action === "packed") setPacked(new Date().toISOString());
      if (action === "reopen") setPacked(null);
      setDialog(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu kiểm hàng.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="admin-card oms-panel">
      <h2>Kiểm hàng và đóng gói</h2>
      <div className="oms-packing-progress">
        <progress
          max={total || 1}
          value={completed}
          aria-label="Tiến độ kiểm hàng"
        />
        <strong>
          {completed} / {total} mặt hàng hoàn tất
        </strong>
      </div>
      {packed ? (
        <p className="oms-notice">
          <strong>Đã đóng gói</strong> ·{" "}
          {order.status === "packing"
            ? "Sẵn sàng bàn giao vận chuyển."
            : "Lịch sử kiểm hàng, chỉ đọc."}
        </p>
      ) : null}
      <ul className="oms-packing-list">
        {order.items.map((item) => {
          const check = checks.find((c) => c.order_item_id === item.id);
          return check ? (
            <PackingItem
              key={`${item.id}-${check.version}`}
              item={item}
              check={check}
              readOnly={
                !canManage || order.status !== "packing" || Boolean(packed)
              }
              disabled={
                busy ||
                !canManage ||
                order.status !== "packing" ||
                Boolean(packed)
              }
              onSave={(q) => mutate("check", { quantity: q }, check)}
              onIssue={(resolve) => {
                setError("");
                setDialog({
                  action: resolve ? "resolve" : "discrepancy",
                  check,
                });
              }}
            />
          ) : null;
        })}
      </ul>
      <div className="oms-document-toolbar">
        {canManage && order.status === "packing" && !packed ? (
          <button
            type="button"
            className="admin-button"
            disabled={busy || completed !== total || !total}
            onClick={() => {
              setError("");
              setDialog({ action: "packed" });
            }}
          >
            Hoàn tất đóng gói
          </button>
        ) : null}
        {canReopen && order.status === "packing" && packed ? (
          <button
            type="button"
            className="admin-button admin-button--quiet"
            disabled={busy}
            onClick={() => {
              setError("");
              setDialog({ action: "reopen" });
            }}
          >
            Mở lại đóng gói
          </button>
        ) : null}
        <span role="status">
          {busy ? "Đang lưu…" : "Tiến độ đã lưu trong hệ thống."}
        </span>
      </div>
      {error && !dialog ? (
        <p className="oms-error" role="alert">
          {error}{" "}
          <button
            type="button"
            className="oms-text-button"
            onClick={() => router.refresh()}
          >
            Tải lại
          </button>
        </p>
      ) : null}
      {dialog ? (
        <OperationDialog
          title={
            dialog.action === "packed"
              ? "Hoàn tất đóng gói"
              : dialog.action === "reopen"
                ? "Mở lại đóng gói"
                : dialog.action === "resolve"
                  ? "Giải quyết sai lệch"
                  : "Báo sai lệch kiểm hàng"
          }
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(data) =>
            mutate(
              dialog.action,
              dialog.action === "packed"
                ? {}
                : dialog.action === "reopen"
                  ? { reason: String(data.get("note")) }
                  : {
                      note: String(data.get("note")),
                      type: String(data.get("type")),
                    },
              dialog.check,
            )
          }
        >
          {dialog.action === "packed" ? (
            <p>
              Xác nhận đã kiểm đủ sản phẩm thực tế. Sau khi hoàn tất, cần mở lại
              với lý do để sửa kiểm hàng.
            </p>
          ) : (
            <>
              {dialog.action === "discrepancy" ? (
                <label className="admin-field">
                  Loại sai lệch
                  <select name="type" required>
                    {Object.entries(discrepancyLabels).map(([v, l]) => (
                      <option value={v} key={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="admin-field">
                {dialog.action === "reopen"
                  ? "Lý do mở lại"
                  : "Ghi chú giải thích"}
                <textarea
                  name="note"
                  required
                  minLength={1}
                  maxLength={1000}
                  rows={3}
                />
              </label>
            </>
          )}
        </OperationDialog>
      ) : null}
    </section>
  );
}
