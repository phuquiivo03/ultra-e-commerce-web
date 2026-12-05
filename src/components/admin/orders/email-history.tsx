"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { omsDate } from "@/lib/admin/orders/model";
import type { EmailJob, OrderOperations } from "@/lib/admin/orders/operations";
import { orderPost } from "./shared";
import { OperationDialog } from "./operation-dialog";

const labels: Record<string, string> = {
  pending: "Chờ gửi",
  processing: "Đang gửi",
  sent: "Đã gửi",
  failed: "Gửi thất bại",
};
const types: Record<string, string> = {
  confirmed: "Xác nhận đơn hàng",
  shipping: "Đang giao hàng",
  delivered: "Giao thành công",
  cancelled: "Hủy đơn hàng",
};
export function OrderEmailHistory({
  id,
  version,
  status,
  history,
  canRetry,
  canResend,
}: {
  id: string;
  version: number;
  status: string;
  history: NonNullable<OrderOperations["emails"]>;
  canRetry: boolean;
  canResend: boolean;
}) {
  const router = useRouter(),
    lock = useRef(false);
  const [rows, setRows] = useState(history.rows),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dialog, setDialog] = useState<{
    job: EmailJob;
    action: "email_retry" | "email_resend";
  } | null>(null);
  return (
    <section className="admin-card oms-panel">
      <details>
        <summary>
          <strong>Lịch sử email ({history.total})</strong>
        </summary>
        <p className="oms-muted">
          Đã gửi: nhà cung cấp đã chấp nhận email. Chưa xác nhận thư đến hộp thư
          người nhận.
        </p>
        {rows.length ? (
          <ul className="oms-email-list">
            {rows.map((job) => (
              <li key={job.id}>
                <strong>{types[job.email_type] ?? "Thông báo đơn hàng"}</strong>
                <span>{job.recipient}</span>
                <span>
                  {labels[job.status]} · {job.attempt_count} lần thử
                </span>
                <small>Tạo: {omsDate.format(new Date(job.created_at))}</small>
                {job.last_attempt_at ? (
                  <small>
                    Thử gần nhất:{" "}
                    {omsDate.format(new Date(job.last_attempt_at))}
                  </small>
                ) : null}
                {job.sent_at ? (
                  <small>
                    Nhà cung cấp chấp nhận:{" "}
                    {omsDate.format(new Date(job.sent_at))}
                  </small>
                ) : null}
                {job.last_error_code ? (
                  <p className="oms-error">
                    {job.last_error_code === "idempotency_expired"
                      ? "Quá thời hạn thử lại an toàn; cần kiểm tra nhà cung cấp."
                      : job.last_error_code === "attempts_exhausted"
                        ? "Đã hết số lần thử tự động."
                        : "Gửi chưa thành công. Kiểm tra cấu hình hoặc thử lại sau."}
                  </p>
                ) : null}
                {canRetry && job.status === "failed" ? (
                  <button
                    type="button"
                    className="oms-text-button"
                    disabled={
                      busy || job.last_error_code === "idempotency_expired"
                    }
                    onClick={() => {
                      setError("");
                      setDialog({ job, action: "email_retry" });
                    }}
                  >
                    Thử gửi lại
                  </button>
                ) : null}
                {canResend &&
                job.status === "sent" &&
                status === job.email_type ? (
                  <button
                    type="button"
                    className="oms-text-button"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setDialog({ job, action: "email_resend" });
                    }}
                  >
                    Gửi lại thông báo
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Chưa có thông báo trạng thái. Đơn không có email sẽ không tạo thông
            báo.
          </p>
        )}
        {rows.length < history.total ? (
          <button
            className="oms-text-button"
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const result = await orderPost<OrderOperations>({
                  action: "email_history",
                  id,
                  offset: rows.length,
                });
                setRows((prev) => [...prev, ...(result.emails?.rows ?? [])]);
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Không thể tải lịch sử.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Tải thêm email
          </button>
        ) : null}
        {error && !dialog ? (
          <p role="alert" className="oms-error">
            {error}
          </p>
        ) : null}
      </details>
      {dialog ? (
        <OperationDialog
          title={
            dialog.action === "email_retry"
              ? "Thử lại email thất bại"
              : "Gửi lại thông báo đã gửi"
          }
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              await orderPost({
                id,
                version,
                action: dialog.action,
                payload: { jobId: dialog.job.id, confirmed: true },
              });
              setDialog(null);
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể xử lý email.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>
            {dialog.action === "email_retry"
              ? "Đưa thông báo thất bại vào hàng đợi và giữ lịch sử thử lại."
              : "Tạo một thông báo mới cho trạng thái hiện tại, dùng thông tin vận đơn mới nhất. Khách hàng sẽ nhận thêm một email."}
          </p>
          <p>Người nhận: {dialog.job.recipient}</p>
        </OperationDialog>
      ) : null}
    </section>
  );
}
