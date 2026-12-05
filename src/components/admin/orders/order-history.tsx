"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  actorLabels,
  eventLabels,
  omsDate,
  type History,
  type OrderActivity,
  type OrderNote,
} from "@/lib/admin/orders/model";
import { orderStatusLabels } from "@/lib/orders";
import { orderPost } from "./shared";

export function OrderNotes({
  id,
  version,
  history,
  canAdd,
}: {
  id: string;
  version: number;
  history: History<OrderNote> | null;
  canAdd: boolean;
}) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  return (
    <section className="admin-card oms-panel">
      <h2>Ghi chú nội bộ</h2>
      <p className="oms-muted">
        Chỉ nhân viên có quyền được xem. Ghi chú đã thêm không thể sửa hoặc xóa.
      </p>
      {canAdd ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (guard.current || !content.trim()) return;
            guard.current = true;
            setBusy(true);
            setError("");
            setMessage("");
            try {
              await orderPost({
                action: "note",
                id,
                version,
                payload: { content: content.trim() },
              });
              setContent("");
              setMessage("Đã thêm ghi chú nội bộ.");
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể thêm ghi chú.",
              );
            } finally {
              guard.current = false;
              setBusy(false);
            }
          }}
        >
          <label className="admin-field">
            Nội dung ghi chú
            <textarea
              rows={3}
              required
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>
          <div className="oms-note-footer">
            <span>{content.length}/2.000 ký tự</span>
            <button
              type="submit"
              className="admin-button"
              disabled={busy || !content.trim()}
            >
              {busy ? "Đang thêm…" : "Thêm ghi chú"}
            </button>
          </div>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="oms-error">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="oms-success">
          {message}
        </p>
      ) : null}
      {history ? (
        <HistoryList
          key={JSON.stringify(history)}
          id={id}
          kind="notes"
          initial={history}
        />
      ) : (
        <p className="oms-muted">Bạn không có quyền đọc ghi chú.</p>
      )}
    </section>
  );
}
export function OrderActivityHistory({
  id,
  history,
}: {
  id: string;
  history: History<OrderActivity>;
}) {
  return (
    <section className="admin-card oms-panel">
      <h2>Lịch sử hoạt động</h2>
      <p className="oms-muted">
        Chỉ hiển thị các thao tác thực tế đã được ghi nhận. Đơn lịch sử có thể
        chưa có đầy đủ sự kiện.
      </p>
      <HistoryList
        key={JSON.stringify(history)}
        id={id}
        kind="activity"
        initial={history}
      />
    </section>
  );
}
function HistoryList({
  id,
  kind,
  initial,
}: {
  id: string;
  kind: "notes" | "activity";
  initial: History<OrderNote> | History<OrderActivity>;
}) {
  const [rows, setRows] = useState<Array<OrderNote | OrderActivity>>(
    initial.rows,
  );
  const [total, setTotal] = useState(initial.total);
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [error, setError] = useState("");
  return (
    <>
      <ol className="oms-history">
        {rows.map((row) => (
          <li key={row.id}>
            <div className="oms-history-heading">
              <strong>
                {"event_type" in row
                  ? (eventLabels[row.event_type] ?? "Cập nhật đơn hàng")
                  : row.author_name_snapshot}
              </strong>
              <time dateTime={row.created_at}>
                {omsDate.format(new Date(row.created_at))}
              </time>
            </div>
            {"content" in row ? (
              <p className="oms-plain-text">{row.content}</p>
            ) : (
              <>
                <p>
                  {actorLabels[row.actor_type] ?? "Hệ thống"} ·{" "}
                  {row.actor_name_snapshot}
                </p>
                {row.previous_status && row.new_status ? (
                  <small>
                    {orderStatusLabels[row.previous_status] ?? "Chưa xác định"}{" "}
                    → {orderStatusLabels[row.new_status] ?? "Chưa xác định"}
                  </small>
                ) : null}
                {typeof row.metadata.reason === "string" ? (
                  <p className="oms-plain-text">{row.metadata.reason}</p>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ol>
      {rows.length === 0 ? (
        <p className="oms-muted">
          {kind === "notes"
            ? "Chưa có ghi chú nội bộ."
            : "Chưa có hoạt động được ghi nhận."}
        </p>
      ) : null}
      {error ? (
        <p className="oms-error" role="alert">
          {error}
        </p>
      ) : null}
      {rows.length < total ? (
        <button
          type="button"
          className="admin-button admin-button--quiet"
          disabled={busy}
          onClick={async () => {
            if (guard.current) return;
            guard.current = true;
            setBusy(true);
            setError("");
            try {
              const next = await orderPost<
                History<OrderNote> | History<OrderActivity>
              >({ action: "history", id, kind, offset: rows.length });
              setRows((previous) => [...previous, ...next.rows]);
              setTotal(next.total);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể tải lịch sử.",
              );
            } finally {
              guard.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang tải…" : `Xem thêm (${rows.length}/${total})`}
        </button>
      ) : null}
    </>
  );
}
