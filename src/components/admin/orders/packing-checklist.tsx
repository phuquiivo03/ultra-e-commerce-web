"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderDetail } from "@/lib/admin/orders/model";
import type {
  OrderOperations,
  PackingDraft,
  PackingSubmission,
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
  onQuantity,
  onIssue,
}: {
  item: OrderDetail["items"][number];
  check: PackingDraft;
  disabled: boolean;
  readOnly: boolean;
  onQuantity: (quantity: number) => void;
  onIssue: (resolve: boolean) => void;
}) {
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
        {item.sku_snapshot || item.variant_name ? (
          <small>
            {[
              item.sku_snapshot && `SKU: ${item.sku_snapshot}`,
              item.variant_name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        ) : null}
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
          <div className="oms-quantity-controls">
            <button
              className="admin-button admin-button--quiet"
              type="button"
              aria-label={`Giảm số lượng kiểm tra ${item.product_name}`}
              disabled={disabled || check.checked_quantity === 0}
              onClick={() => onQuantity(check.checked_quantity - 1)}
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
                value={check.checked_quantity}
                onChange={(e) =>
                  onQuantity(
                    Math.max(
                      0,
                      Math.min(
                        item.quantity,
                        Math.trunc(Number(e.target.value) || 0),
                      ),
                    ),
                  )
                }
              />
            </label>
            <button
              className="admin-button admin-button--quiet"
              type="button"
              aria-label={`Tăng số lượng kiểm tra ${item.product_name}`}
              disabled={disabled || check.checked_quantity === item.quantity}
              onClick={() => onQuantity(check.checked_quantity + 1)}
            >
              +
            </button>
            <button
              className="oms-text-button"
              type="button"
              disabled={disabled || check.checked_quantity === item.quantity}
              onClick={() => onQuantity(item.quantity)}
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
          </div>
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
  const [checks, setChecks] = useState<PackingDraft[]>(operations.checks);
  const [version, setVersion] = useState(order.version);
  const [sourceVersion, setSourceVersion] = useState(order.version);
  const [packed, setPacked] = useState(operations.packed_at);
  const [dirty, setDirty] = useState(false);
  const [issues, setIssues] = useState<PackingSubmission["issues"]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dialog, setDialog] = useState<{
    action: "reopen" | "discrepancy" | "resolve";
    check?: PackingDraft;
  } | null>(null);
  const lock = useRef(false);
  // A refresh after our own submission keeps its validation result visible.
  // Unsubmitted drafts retain their original version and will conflict safely
  // if another member of staff has changed the order in the meantime.
  if (sourceVersion !== order.version) {
    setSourceVersion(order.version);
    if (!dirty && version !== order.version) {
      setChecks(operations.checks);
      setVersion(order.version);
      setPacked(operations.packed_at);
      setIssues([]);
    }
  }
  const completed = checks.filter(
    (c) =>
      c.checked_quantity ===
        order.items.find((i) => i.id === c.order_item_id)?.quantity &&
      !c.discrepancy_type,
  ).length;
  const total = order.items.length;
  function updateDraft(id: string, patch: Partial<PackingDraft>) {
    setChecks((prev) =>
      prev.map((c) => (c.order_item_id === id ? { ...c, ...patch } : c)),
    );
    setDirty(true);
    setIssues([]);
    setError("");
  }
  async function submitPacking() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setIssues([]);
    try {
      const result = await orderPost<PackingSubmission>({
        id: order.id,
        version,
        action: "packing_submit",
        payload: {
          checks: checks.map((c) => ({
            itemId: c.order_item_id,
            checkVersion: c.version,
            quantity: c.checked_quantity,
            discrepancyType: c.discrepancy_type,
            discrepancyNote: c.discrepancy_note,
            resolutionNote: c.resolution_note ?? null,
          })),
        },
      });
      setChecks(result.checks);
      setVersion(result.version);
      setPacked(result.packedAt);
      setDirty(false);
      setIssues(result.issues);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể hoàn tất đóng gói.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function reopen(reason: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await orderPost<{ version: number }>({
        id: order.id,
        version,
        action: "reopen",
        payload: { reason },
      });
      setVersion(result.version);
      setPacked(null);
      setDialog(null);
      setIssues([]);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể mở lại đóng gói.");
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
              key={item.id}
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
              onQuantity={(q) =>
                updateDraft(check.order_item_id, { checked_quantity: q })
              }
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
            disabled={busy}
            onClick={submitPacking}
          >
            {busy ? "Đang kiểm tra…" : "Hoàn tất đóng gói"}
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
          {busy
            ? "Đang kiểm tra và lưu dữ liệu…"
            : packed
              ? "Tiến độ đã lưu trong hệ thống."
              : dirty
                ? "Có thay đổi chưa lưu. Nhấn Hoàn tất đóng gói để kiểm tra và lưu."
                : "Chỉnh số lượng tại đây; hệ thống chỉ kiểm tra và lưu khi nhấn Hoàn tất đóng gói."}
        </span>
      </div>
      {issues.length ? (
        <div className="oms-notice" role="alert">
          <strong>Chưa thể hoàn tất đóng gói</strong>
          <p>Tiến độ đã lưu. Hãy kiểm tra các mặt hàng sau:</p>
          <ul>
            {issues.map((issue) => (
              <li key={issue.order_item_id}>
                {issue.product_name}: {issue.checked_quantity} /{" "}
                {issue.required_quantity}
                {issue.checked_quantity < issue.required_quantity
                  ? ` — thiếu ${issue.required_quantity - issue.checked_quantity} sản phẩm`
                  : ""}
                {issue.discrepancy_type
                  ? ` — chưa giải quyết: ${discrepancyLabels[issue.discrepancy_type] ?? "Sai lệch"}`
                  : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error && !dialog ? (
        <p className="oms-error" role="alert">
          {error}{" "}
          <button
            type="button"
            className="oms-text-button"
            onClick={() => {
              setChecks(operations.checks);
              setVersion(order.version);
              setPacked(operations.packed_at);
              setDirty(false);
              setIssues([]);
              setError("");
              router.refresh();
            }}
          >
            Tải lại
          </button>
        </p>
      ) : null}
      {dialog ? (
        <OperationDialog
          title={
            dialog.action === "reopen"
              ? "Mở lại đóng gói"
              : dialog.action === "resolve"
                ? "Giải quyết sai lệch"
                : "Báo sai lệch kiểm hàng"
          }
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(data) => {
            const note = String(data.get("note") ?? "").trim();
            if (!note) {
              setError("Nhập ghi chú giải thích.");
              return;
            }
            if (dialog.action === "reopen") {
              void reopen(note);
              return;
            }
            if (dialog.check)
              updateDraft(
                dialog.check.order_item_id,
                dialog.action === "resolve"
                  ? {
                      discrepancy_type: null,
                      discrepancy_note: null,
                      resolution_note: note,
                    }
                  : {
                      discrepancy_type: String(data.get("type")),
                      discrepancy_note: note,
                    },
              );
            setDialog(null);
          }}
        >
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
        </OperationDialog>
      ) : null}
    </section>
  );
}
