"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LockKeyhole, X } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { CopyButton } from "@/components/product-detail/copy-button";
import {
  SourcingInformation,
  SourcingContact,
} from "@/components/sourcing/request-details";
import {
  SourcingStatusBadge,
  SourcingTimeline,
} from "@/components/sourcing/shared";
import {
  actionLabels,
  reasonRequired,
  sourcingDate,
  statusLabels,
  transitions,
  sourceLabels,
  type SourcingStatus,
  type SourcingDetail,
} from "@/lib/sourcing/model";
import { invalidateAdminCache } from "@/lib/admin/cache-events";
async function post(body: unknown) {
  const response = await fetch("/api/admin/sourcing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data as SourcingDetail;
}

export function AdminSourcingDetail({
  initial,
  actor,
}: {
  initial: SourcingDetail;
  actor: string;
}) {
  const [detail, setDetail] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [feedback, setFeedback] = useState(""),
    [note, setNote] = useState(""),
    [target, setTarget] = useState<SourcingStatus | "consultation" | null>(
      null,
    ),
    [offset, setOffset] = useState(0);
  const lock = useRef(false),
    pending = useRef<{ signature: string; id: string } | null>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const r = detail.request,
    caps = detail.capabilities ?? {},
    next = transitions[r.status],
    canAssignSelf = detail.staff?.some((s) => s.id === actor);
  useEffect(() => {
    if (target) dialog.current?.showModal();
    else dialog.current?.close();
  }, [target]);
  async function mutate(action: string, payload: Record<string, unknown>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    const signature = JSON.stringify([r.id, r.version, action, payload]);
    if (pending.current?.signature !== signature)
      pending.current = { signature, id: crypto.randomUUID() };
    try {
      const result = await post({
        id: r.id,
        version: r.version,
        action,
        payload,
        operation: pending.current.id,
      });
      setDetail(result);
      invalidateAdminCache("sourcing");
      setOffset(0);
      setFeedback("Đã cập nhật yêu cầu.");
      pending.current = null;
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function refresh() {
    setBusy(true);
    try {
      setDetail(await post({ id: r.id, action: "detail", offset: 0 }));
      setOffset(0);
      setError("");
      setFeedback("Đã tải dữ liệu mới nhất.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function history() {
    setBusy(true);
    try {
      const part = await post({
        id: r.id,
        action: "detail",
        offset: offset + 30,
      });
      setDetail((current) => ({
        ...current,
        notes: [...(current.notes ?? []), ...(part.notes ?? [])].filter(
          (n, i, arr) => arr.findIndex((a) => a.id === n.id) === i,
        ),
        activity: [...current.activity, ...part.activity].filter(
          (a, i, arr) => arr.findIndex((b) => b.id === a.id) === i,
        ),
      }));
      setOffset((v) => v + 30);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="admin-sourcing">
      <header className="sourcing-detail-heading">
        <div>
          <Link className="sourcing-back" href="/admin/sourcing">
            ← Yêu cầu tìm linh kiện
          </Link>
          <p className="sourcing-eyebrow">YÊU CẦU TÌM NGUỒN HÀNG</p>
          <h1>
            {r.request_code}{" "}
            <CopyButton text={r.request_code} label="Sao chép mã" />
          </h1>
          <p>Đã gửi {sourcingDate.format(new Date(r.created_at))}</p>
        </div>
        <div className="sourcing-admin-detail-status">
          <SourcingStatusBadge status={r.status} />
          {caps["sourcing.status.update"] && next[0] ? (
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={() => setTarget(next[0])}
            >
              {actionLabels[next[0]]}
            </button>
          ) : null}
        </div>
      </header>
      {error ? (
        <div className="sourcing-form-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void refresh()} disabled={busy}>
            Tải dữ liệu mới nhất
          </button>
        </div>
      ) : null}
      {feedback ? (
        <p className="sourcing-admin-feedback" role="status">
          <Icon name="check" size={15} />
          {feedback}
        </p>
      ) : null}
      <div className="sourcing-layout">
        <div className="sourcing-detail-stack">
          <SourcingInformation
            detail={{
              ...detail,
              request: {
                ...r,
                images: caps["sourcing.images.read"] ? r.images : [],
              },
            }}
          />
          {caps["sourcing.notes.read"] || caps["sourcing.notes.manage"] ? (
            <section className="sourcing-detail-panel sourcing-internal-notes">
              <h2>
                <LockKeyhole size={17} />
                Ghi chú nội bộ
              </h2>
              <p className="sourcing-field-help">
                Chỉ nhân viên được cấp quyền có thể xem.
              </p>
              {caps["sourcing.notes.manage"] ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await mutate("note", { note })) setNote("");
                  }}
                >
                  <label
                    className="visually-hidden"
                    htmlFor="sourcing-internal-note"
                  >
                    Nội dung ghi chú nội bộ
                  </label>
                  <textarea
                    id="sourcing-internal-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={2000}
                    rows={3}
                    placeholder="Thông số cần kiểm tra, kết quả tìm nguồn, nội dung trao đổi..."
                    required
                    disabled={busy}
                  />
                  <div>
                    <span>{note.length}/2.000</span>
                    <button
                      className="sourcing-outline-button"
                      type="submit"
                      disabled={busy || !note.trim()}
                    >
                      Thêm ghi chú
                    </button>
                  </div>
                </form>
              ) : null}
              {caps["sourcing.notes.read"] ? (
                detail.notes?.length ? (
                  <ol className="sourcing-notes-list">
                    {detail.notes.map((n) => (
                      <li key={n.id}>
                        <div>
                          <strong>{n.author_name}</strong>
                          <time dateTime={n.created_at}>
                            {sourcingDate.format(new Date(n.created_at))}
                          </time>
                        </div>
                        <p className="sourcing-preserve">{n.content}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="sourcing-field-help">Chưa có ghi chú nội bộ.</p>
                )
              ) : null}
            </section>
          ) : null}
          <section className="sourcing-detail-panel">
            <h2>Lịch sử hoạt động</h2>
            <SourcingTimeline activity={detail.activity} internal />
            {detail.activity.length < detail.historyTotal ||
            (detail.notes?.length ?? 0) < (detail.notesTotal ?? 0) ? (
              <button
                type="button"
                className="sourcing-outline-button sourcing-history-more"
                onClick={() => void history()}
                disabled={busy}
              >
                Xem thêm lịch sử và ghi chú
              </button>
            ) : null}
          </section>
        </div>
        <aside className="sourcing-detail-stack">
          <SourcingContact detail={detail} copy />
          <section className="sourcing-detail-panel">
            <h2>Nhân viên phụ trách</h2>
            {r.assigned_to ? (
              <div className="sourcing-assigned-person">
                <span>
                  {(r.assigned_name || "NV")
                    .split(/\s+/)
                    .slice(-2)
                    .map((p) => p[0])
                    .join("")}
                </span>
                <div>
                  <strong>{r.assigned_name || "Nhân viên"}</strong>
                  <small>Phụ trách yêu cầu này</small>
                </div>
              </div>
            ) : (
              <p className="sourcing-field-help">
                Chưa phân công người phụ trách.
              </p>
            )}
            {caps["sourcing.assign"] ? (
              <form
                className="sourcing-assignment-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  await mutate("assign", {
                    assigned_to: fields.get("assigned_to") || "",
                  });
                }}
              >
                <label htmlFor="sourcing-assignee">Phân công cho</label>
                <select
                  id="sourcing-assignee"
                  name="assigned_to"
                  key={r.assigned_to}
                  defaultValue={r.assigned_to ?? ""}
                  disabled={busy}
                >
                  <option value="">Chưa phân công</option>
                  {detail.staff?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div>
                  {!r.assigned_to && canAssignSelf ? (
                    <button
                      className="button button--primary"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void mutate("assign", { assigned_to: actor })
                      }
                    >
                      Nhận phụ trách
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    className="sourcing-outline-button"
                    disabled={busy}
                  >
                    Lưu phân công
                  </button>
                </div>
                <p className="sourcing-field-help">
                  Phân công không tự thay đổi trạng thái yêu cầu.
                </p>
              </form>
            ) : null}
          </section>
          <section className="sourcing-detail-panel">
            <h2>Xử lý yêu cầu</h2>
            <p className="sourcing-field-help">
              Báo giá và đồng ý mua được ghi nhận từ trao đổi qua Zalo. Chưa tạo
              đơn hàng hoặc thanh toán.
            </p>
            <div className="sourcing-status-actions">
              {caps["sourcing.status.update"]
                ? next.map((status, i) => (
                    <button
                      className={
                        i === 0
                          ? "button button--primary"
                          : "sourcing-outline-button"
                      }
                      type="button"
                      key={status}
                      onClick={() => setTarget(status)}
                      disabled={busy}
                    >
                      {status === "sourcing" &&
                      ["quoted", "accepted"].includes(r.status)
                        ? "Quay lại tìm nguồn"
                        : actionLabels[status]}
                    </button>
                  ))
                : null}
              {caps["sourcing.manage"] ? (
                <button
                  className="sourcing-outline-button"
                  type="button"
                  onClick={() => setTarget("consultation")}
                  disabled={busy}
                >
                  Ghi nhận đã tư vấn qua Zalo
                </button>
              ) : null}
              {!next.length ? (
                <p className="sourcing-field-help">
                  Yêu cầu đã kết thúc, không thể tự mở lại.
                </p>
              ) : null}
            </div>
          </section>
          <section className="sourcing-detail-panel">
            <h2>Thông tin yêu cầu</h2>
            <dl className="sourcing-contact">
              <div>
                <dt>Nguồn gửi</dt>
                <dd>{sourceLabels[r.source]}</dd>
              </div>
              {r.search_query ? (
                <div>
                  <dt>Từ khóa tìm kiếm ban đầu</dt>
                  <dd>{r.search_query}</dd>
                </div>
              ) : null}
              <div>
                <dt>Cập nhật gần nhất</dt>
                <dd>{sourcingDate.format(new Date(r.updated_at))}</dd>
              </div>
              <div>
                <dt>Phiên bản dữ liệu</dt>
                <dd>{r.version}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
      <dialog
        className="sourcing-action-dialog"
        ref={dialog}
        onCancel={() => {
          if (!busy) setTarget(null);
        }}
        onClose={() => setTarget(null)}
        aria-labelledby="sourcing-action-heading"
      >
        {target ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              const ok = await mutate(
                target === "consultation" ? "consultation" : "status",
                {
                  ...values,
                  ...(target === "consultation" ? {} : { status: target }),
                  confirmed: values.confirmed === "on",
                },
              );
              if (ok) setTarget(null);
            }}
          >
            <header>
              <h2 id="sourcing-action-heading">
                {target === "consultation"
                  ? "Ghi nhận tư vấn qua Zalo"
                  : actionLabels[target]}
              </h2>
              <button
                type="button"
                aria-label="Đóng xác nhận"
                onClick={() => setTarget(null)}
                disabled={busy}
              >
                <X size={20} />
              </button>
            </header>
            <p>
              {target === "consultation"
                ? "Chỉ ghi nhận sau khi đã trao đổi với khách hàng. Thao tác này không tự gửi tin nhắn."
                : `Chuyển từ “${statusLabels[r.status]}” sang “${statusLabels[target]}”.`}
            </p>
            <label htmlFor="sourcing-action-reason">
              {target === "consultation"
                ? "Nội dung trao đổi"
                : "Lý do / thông tin xử lý"}
              {target === "consultation" || reasonRequired(r.status, target)
                ? " *"
                : " (không bắt buộc)"}
            </label>
            <textarea
              key={target}
              id="sourcing-action-reason"
              name="reason"
              rows={3}
              maxLength={1000}
              minLength={
                target === "consultation" || reasonRequired(r.status, target)
                  ? 5
                  : undefined
              }
              required={
                target === "consultation" || reasonRequired(r.status, target)
              }
              disabled={busy}
              placeholder="Nhập nội dung để đội ngũ nắm được tình hình..."
            />
            {caps["sourcing.notes.manage"] && target !== "consultation" ? (
              <>
                <label htmlFor="sourcing-action-note">
                  Ghi chú nội bộ (không bắt buộc)
                </label>
                <textarea
                  id="sourcing-action-note"
                  name="note"
                  rows={2}
                  maxLength={2000}
                  disabled={busy}
                />
              </>
            ) : null}
            {["cancelled", "unavailable", "closed"].includes(target) ? (
              <label className="sourcing-terminal-confirm">
                <input
                  type="checkbox"
                  name="confirmed"
                  required
                  disabled={busy}
                />
                Tôi xác nhận kết thúc yêu cầu. Không thể tự mở lại sau thao tác
                này.
              </label>
            ) : null}
            {error ? (
              <p className="sourcing-error" role="alert">
                {error}
              </p>
            ) : null}
            <footer>
              <button
                type="button"
                className="sourcing-outline-button"
                onClick={() => setTarget(null)}
                disabled={busy}
              >
                Quay lại
              </button>
              <button
                type="submit"
                className="button button--primary"
                disabled={busy}
              >
                {busy ? "Đang lưu…" : "Xác nhận"}
              </button>
            </footer>
          </form>
        ) : null}
      </dialog>
    </div>
  );
}
