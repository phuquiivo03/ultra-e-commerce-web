"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SourcingStatusBadge } from "@/components/sourcing/shared";
import {
  parseSourcingFilters,
  requestSummary,
  sourcingDate,
  statuses,
  statusLabels,
  sources,
  sourceLabels,
  type SourcingFilters,
  type SourcingList,
} from "@/lib/sourcing/model";

export function AdminSourcingList({
  initial,
  filters: original,
  canReadImages,
}: {
  initial: SourcingList;
  filters: SourcingFilters;
  canReadImages: boolean;
}) {
  const [data, setData] = useState(initial),
    [filters, setFilters] = useState(original),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null),
    form = useRef<HTMLFormElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function load(next: SourcingFilters, q = search) {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/sourcing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", filters: next, search: q }),
        cache: "no-store",
        signal: active.signal,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (!active.signal.aborted) {
        setData(result);
        setFilters(next);
        setSearch(q);
      }
    } catch (e) {
      if (!active.signal.aborted) setError((e as Error).message);
    } finally {
      if (!active.signal.aborted) setBusy(false);
    }
  }
  const filtered =
      !!search ||
      Object.entries(filters).some(
        ([key, value]) => !["page", "sort"].includes(key) && !!value,
      ),
    pages = Math.max(1, Math.ceil(data.total / 20));
  return (
    <div className="admin-sourcing">
      <header className="admin-page-heading sourcing-admin-heading">
        <div>
          <p className="admin-eyebrow">DỊCH VỤ KHÁCH HÀNG</p>
          <h1>Yêu cầu tìm linh kiện</h1>
          <p>Quản lý nhu cầu tìm nguồn hàng và tư vấn khách hàng.</p>
        </div>
        <button
          className="sourcing-outline-button"
          type="button"
          disabled={busy}
          onClick={() => void load(filters)}
        >
          <Icon name="reset" size={15} />
          Làm mới
        </button>
      </header>
      <div className="sourcing-admin-stats">
        {[
          ["Yêu cầu mới", data.stats?.new ?? 0, "cpu"],
          ["Đang xử lý", data.stats?.processing ?? 0, "search"],
          ["Đã gửi báo giá", data.stats?.quoted ?? 0, "book-open"],
          ["Khách đã đồng ý", data.stats?.accepted ?? 0, "check"],
        ].map(([label, value, icon]) => (
          <div className="sourcing-admin-stat" key={label}>
            <div>
              <span>{label}</span>
              <strong>{Number(value).toLocaleString("vi-VN")}</strong>
            </div>
            <Icon name={icon as "cpu"} size={19} />
          </div>
        ))}
      </div>
      <section
        className="sourcing-admin-list-panel"
        aria-label="Danh sách yêu cầu"
      >
        <nav className="sourcing-admin-tabs" aria-label="Lọc trạng thái">
          <button
            type="button"
            aria-current={!filters.status ? "page" : undefined}
            onClick={() => void load({ ...filters, status: "", page: 1 })}
          >
            Tất cả
          </button>
          {statuses.map((status) => (
            <button
              key={status}
              type="button"
              aria-current={filters.status === status ? "page" : undefined}
              onClick={() => void load({ ...filters, status, page: 1 })}
            >
              {statusLabels[status]}
            </button>
          ))}
        </nav>
        <form
          ref={form}
          className="sourcing-admin-filters"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            void load(
              parseSourcingFilters({
                ...fields,
                status: filters.status,
                page: 1,
              }),
              String(fields.search ?? "").slice(0, 160),
            );
          }}
        >
          <div className="sourcing-admin-search">
            <Icon name="search" size={17} />
            <input
              name="search"
              type="search"
              maxLength={160}
              placeholder="Mã yêu cầu, linh kiện, tên khách, số điện thoại…"
              aria-label="Tìm yêu cầu"
            />
          </div>
          <details className="sourcing-filter-details">
            <summary>
              <Icon name="sliders" size={15} />
              Bộ lọc
            </summary>
            <div>
              <label>
                Phụ trách
                <select name="assigned" defaultValue={original.assigned}>
                  <option value="">Tất cả nhân viên</option>
                  <option value="unassigned">Chưa phân công</option>
                  {initial.staff?.map((staff) => (
                    <option value={staff.id} key={staff.id}>
                      {staff.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Nguồn yêu cầu
                <select name="source" defaultValue={original.source}>
                  <option value="">Tất cả nguồn</option>
                  {sources.map((source) => (
                    <option value={source} key={source}>
                      {sourceLabels[source]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Từ ngày
                <input name="from" type="date" defaultValue={original.from} />
              </label>
              <label>
                Đến ngày
                <input name="to" type="date" defaultValue={original.to} />
              </label>
              <label>
                Sắp xếp
                <select name="sort" defaultValue={original.sort}>
                  <option value="newest">Mới nhất trước</option>
                  <option value="oldest">Cũ nhất trước</option>
                </select>
              </label>
              <button
                type="submit"
                className="button button--primary"
                disabled={busy}
              >
                Áp dụng bộ lọc
              </button>
            </div>
          </details>
          <button
            type="submit"
            className="sourcing-outline-button"
            disabled={busy}
          >
            Tìm kiếm
          </button>
          {filtered ? (
            <button
              type="button"
              className="sourcing-admin-clear"
              onClick={() => {
                form.current?.reset();
                void load(parseSourcingFilters({}), "");
              }}
            >
              Xóa bộ lọc
            </button>
          ) : null}
        </form>
        <div className="sourcing-admin-results" role="status">
          <span>
            {busy
              ? "Đang tải yêu cầu…"
              : `${data.total.toLocaleString("vi-VN")} yêu cầu${filtered ? " phù hợp" : ""}`}
          </span>
          <span>Trao đổi, báo giá và đồng ý được ghi nhận từ Zalo.</span>
        </div>
        {error ? (
          <div className="sourcing-form-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => void load(filters)}>
              Thử lại
            </button>
          </div>
        ) : null}
        <div className="sourcing-admin-table-scroll" aria-busy={busy}>
          <table className="sourcing-admin-table">
            <thead>
              <tr>
                {[
                  "Yêu cầu",
                  "Linh kiện",
                  "Khách hàng",
                  "Phụ trách",
                  "Trạng thái",
                  "Thao tác",
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.requests.map((r) => (
                <tr key={r.id}>
                  <td data-label="Yêu cầu">
                    <Link
                      href={`/admin/sourcing/${r.id}`}
                      className="sourcing-table-code"
                    >
                      {r.request_code}
                    </Link>
                    <small>{sourcingDate.format(new Date(r.created_at))}</small>
                  </td>
                  <td data-label="Linh kiện">
                    <div className="sourcing-table-component">
                      {r.images[0] && canReadImages ? (
                        <Image
                          src={`/api/sourcing/images/${r.images[0].id}`}
                          alt=""
                          width={42}
                          height={42}
                          unoptimized
                          loading="lazy"
                        />
                      ) : (
                        <span className="sourcing-table-placeholder">
                          <Icon name="cpu" size={20} />
                        </span>
                      )}
                      <div>
                        <Link
                          href={`/admin/sourcing/${r.id}`}
                          className="sourcing-table-title"
                          title={requestSummary(r)}
                        >
                          {requestSummary(r)}
                        </Link>
                        <small>
                          Số lượng: {r.quantity.toLocaleString("vi-VN")}
                          {r.images.length ? ` · ${r.images.length} ảnh` : ""}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Khách hàng">
                    <strong className="sourcing-table-customer">
                      {r.customer_name}
                    </strong>
                    <small>{r.customer_phone}</small>
                  </td>
                  <td data-label="Phụ trách">
                    {r.assigned_to ? (
                      <span className="sourcing-table-assignee">
                        <span>
                          {(r.assigned_name || "NV")
                            .split(/\s+/)
                            .slice(-2)
                            .map((s) => s[0])
                            .join("")}
                        </span>
                        {r.assigned_name || "Nhân viên"}
                      </span>
                    ) : (
                      <span className="sourcing-table-muted">
                        Chưa phân công
                      </span>
                    )}
                  </td>
                  <td data-label="Trạng thái">
                    <SourcingStatusBadge status={r.status} />
                  </td>
                  <td data-label="Thao tác">
                    <Link
                      className="sourcing-table-action"
                      href={`/admin/sourcing/${r.id}`}
                    >
                      Xem chi tiết <Icon name="arrow-right" size={13} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.requests.length && !busy ? (
          <div className="sourcing-admin-empty">
            <Icon name={filtered ? "search" : "cpu"} size={30} />
            <h2>
              {filtered
                ? "Không có yêu cầu phù hợp"
                : "Chưa có yêu cầu tìm linh kiện"}
            </h2>
            <p>
              {filtered
                ? "Thử từ khóa khác hoặc xóa bộ lọc để xem tất cả yêu cầu."
                : "Yêu cầu mới từ khách hàng sẽ hiển thị tại đây để đội ngũ tiếp nhận."}
            </p>
          </div>
        ) : null}
        <nav className="sourcing-pagination" aria-label="Phân trang yêu cầu">
          <span>
            {data.total
              ? `${(filters.page - 1) * 20 + (data.requests.length ? 1 : 0)}–${(filters.page - 1) * 20 + data.requests.length} / ${data.total}`
              : "0 yêu cầu"}
          </span>
          <div>
            <button
              type="button"
              disabled={busy || filters.page <= 1}
              onClick={() => void load({ ...filters, page: filters.page - 1 })}
            >
              ← Trước
            </button>
            <span>
              Trang {filters.page}/{pages}
            </span>
            <button
              type="button"
              disabled={busy || filters.page >= pages}
              onClick={() => void load({ ...filters, page: filters.page + 1 })}
            >
              Sau →
            </button>
          </div>
        </nav>
      </section>
      <p className="sourcing-admin-privacy">
        <Icon name="shield-check" size={14} />
        Thông tin khách hàng và ảnh tham khảo chỉ dành cho nhân viên được cấp
        quyền.
      </p>
    </div>
  );
}
