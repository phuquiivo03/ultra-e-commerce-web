"use client";
import { useRef, useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import type { Permission } from "@/lib/auth/permissions";
import type { OrderFilters, OrderRow } from "@/lib/admin/orders/model";
import { bulkBlock, type BulkResult } from "@/lib/admin/orders/operations";
import { OperationDialog } from "./operation-dialog";
import { orderPost } from "./shared";

export function OrderExportButton({
  ids,
  filters,
  search,
  filtered = false,
}: {
  ids?: string[];
  filters: OrderFilters;
  search: string;
  filtered?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  return (
    <>
      <button
        type="button"
        className="admin-button admin-button--quiet"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {filtered ? "Xuất Excel theo bộ lọc" : "Xuất Excel đã chọn"}
      </button>
      {open ? (
        <OperationDialog
          title="Xuất Excel đơn hàng"
          busy={busy}
          error={error}
          onClose={() => setOpen(false)}
          confirm="Tải Excel"
          onSubmit={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              const response = await fetch("/api/admin/orders/export", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                cache: "no-store",
                body: JSON.stringify({
                  scope: filtered ? "filtered" : "selected",
                  ids,
                  filters,
                  search,
                }),
              });
              if (!response.ok) {
                const body = await response.json();
                throw new Error(body.error ?? "Không thể xuất dữ liệu.");
              }
              const url = URL.createObjectURL(await response.blob());
              const a = document.createElement("a");
              a.href = url;
              a.download = "don-hang.xlsx";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              setOpen(false);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể xuất Excel.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>
            {filtered
              ? "Xuất tất cả đơn hàng khớp bộ lọc và từ khóa hiện tại, bao gồm các trang khác."
              : `Chỉ xuất ${ids?.length ?? 0} đơn hàng đã chọn trên trang hiện tại.`}
          </p>
          <p>
            Tối đa 5.000 đơn hàng và 20.000 dòng sản phẩm theo cấu hình mặc
            định. Email và địa chỉ chỉ có trong tệp khi bạn được cấp quyền xuất
            thông tin liên hệ.
          </p>
        </OperationDialog>
      ) : null}
    </>
  );
}
const actionLabels = {
  confirm: "Xác nhận đơn hàng",
  pack: "Bắt đầu đóng gói",
  picking: "Tạo phiếu lấy hàng",
  print: "In phiếu đóng gói",
};
export function OrderBulkActions({
  orders,
  capabilities,
  onClear,
  onSuccess,
  filters,
  search,
}: {
  orders: OrderRow[];
  capabilities: Partial<Record<Permission, boolean>>;
  onClear: () => void;
  onSuccess: () => void;
  filters: OrderFilters;
  search: string;
}) {
  const router = useRouter(),
    lock = useRef(false);
  const [action, setAction] = useState<keyof typeof actionLabels | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [result, setResult] = useState<BulkResult | null>(null);
  function reason(o: OrderRow) {
    return action === "confirm" || action === "pack"
      ? bulkBlock(o, action)
      : action === "picking" && !["confirmed", "packing"].includes(o.status)
        ? "Chỉ lấy hàng cho đơn đã xác nhận hoặc đang đóng gói."
        : null;
  }
  const eligible = orders.filter((o) => !reason(o)),
    ineligible = orders.filter((o) => reason(o));
  const overLimit = orders.length > 50;
  return (
    <div
      className="oms-bulk-toolbar"
      role="region"
      aria-label="Thao tác đơn hàng đã chọn"
    >
      <strong>Đã chọn {orders.length} đơn trên trang này</strong>
      <button
        type="button"
        className="oms-text-button"
        disabled={busy}
        onClick={onClear}
      >
        Bỏ chọn tất cả
      </button>
      {(Object.keys(actionLabels) as (keyof typeof actionLabels)[])
        .filter((a) =>
          a === "confirm"
            ? capabilities["orders.bulk.confirm"] &&
              capabilities["orders.confirm"]
            : a === "pack"
              ? capabilities["orders.bulk.pack"] && capabilities["orders.pack"]
              : a === "picking"
                ? capabilities["orders.picking.read"]
                : capabilities["orders.print"],
        )
        .map((a) => (
          <button
            type="button"
            key={a}
            className="admin-button admin-button--quiet"
            disabled={busy || overLimit}
            onClick={() => {
              setError("");
              setAction(a);
            }}
          >
            {actionLabels[a]}
          </button>
        ))}
      {capabilities["orders.export"] ? (
        <OrderExportButton
          ids={orders.map((o) => o.id)}
          filters={filters}
          search={search}
        />
      ) : null}
      {overLimit ? (
        <p>
          Thao tác xử lý và in tối đa 50 đơn mỗi lần. Hãy giảm số đơn đã chọn.
        </p>
      ) : null}
      {action ? (
        <OperationDialog
          title={actionLabels[action]}
          busy={busy}
          error={error}
          onClose={() => setAction(null)}
          confirm={
            ineligible.length
              ? `Chỉ xử lý ${eligible.length} đơn đủ điều kiện`
              : `Xác nhận ${eligible.length} đơn`
          }
          onSubmit={async () => {
            if (lock.current || !eligible.length || overLimit) return;
            if (action === "picking" || action === "print") {
              router.push(
                `/admin/orders/${action === "picking" ? "picking-list" : "packing-slips"}?ids=${eligible.map((o) => o.id).join(",")}`,
              );
              setAction(null);
              return;
            }
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              const outcome = await orderPost<BulkResult>({
                action: "bulk",
                operation: action,
                confirmed: true,
                orders: eligible.map((o) => ({ id: o.id, version: o.version })),
              });
              outcome.skipped.unshift(
                ...ineligible.map((o) => ({ id: o.id, reason: reason(o)! })),
              );
              setResult(outcome);
              setAction(null);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể xử lý hàng loạt.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>
            {orders.length} đơn đã chọn ·{" "}
            <strong>{eligible.length} đủ điều kiện</strong> ·{" "}
            {ineligible.length} không đủ điều kiện.
          </p>
          {action === "confirm" || action === "pack" ? (
            <p>
              Đơn chuyển khoản cần được xác nhận đã nhận đủ tiền. Mỗi đơn được
              kiểm tra lại trên máy chủ và xử lý riêng; đơn đã thay đổi sẽ được
              báo trong kết quả.
            </p>
          ) : null}
          {ineligible.length ? (
            <ul>
              {ineligible.map((o) => (
                <li key={o.id}>
                  {o.lookup_code}: {reason(o)}
                </li>
              ))}
            </ul>
          ) : null}
          {!eligible.length ? (
            <p className="oms-error">
              Không có đơn đủ điều kiện. Đóng hộp thoại và thay đổi lựa chọn.
            </p>
          ) : null}
        </OperationDialog>
      ) : null}
      {result ? (
        <OperationDialog
          title="Kết quả xử lý đơn hàng"
          busy={false}
          error=""
          confirm="Đã hiểu"
          onClose={() => {
            setResult(null);
            onClear();
            onSuccess();
          }}
          onSubmit={() => {
            setResult(null);
            onClear();
            onSuccess();
          }}
        >
          <p>
            {result.successful.length} thành công · {result.skipped.length} bỏ
            qua · {result.failed.length} thất bại.
          </p>
          {[...result.skipped, ...result.failed].length ? (
            <ul>
              {[...result.skipped, ...result.failed].map((r) => (
                <li key={r.id}>
                  {orders.find((o) => o.id === r.id)?.lookup_code ?? r.id}:{" "}
                  {r.reason}
                </li>
              ))}
            </ul>
          ) : null}
        </OperationDialog>
      ) : null}
    </div>
  );
}
