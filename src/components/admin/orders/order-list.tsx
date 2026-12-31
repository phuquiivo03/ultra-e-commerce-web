"use client";
import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Permission } from "@/lib/auth/permissions";
import { currency } from "@/lib/format";
import { orderStatuses, orderStatusLabels } from "@/lib/orders";
import {
  methodLabels,
  metricLabels,
  omsDate,
  orderFilterQuery,
  paymentLabels,
  sortLabels,
  type OrderFilters,
  type OrderListResult,
} from "@/lib/admin/orders/model";
import {
  CopyReference,
  orderPost,
  PaymentStatusIndicator,
  shortOrderReference,
  StatusBadge,
} from "./shared";
import { OrderActions } from "./order-actions";
import { OrderBulkActions, OrderExportButton } from "./bulk-actions";
import { OrderTableHead, OrderTableSkeletonRows } from "./order-table";
import { adminQueryKeys } from "@/lib/admin/query-keys";

const compactMethodLabels: Record<string, string> = {
  cod: "COD",
  bank_transfer: "VietQR",
  store: "Tại cửa hàng",
};

function OrderPaymentCell({
  method,
  status,
  reported,
}: {
  method: string;
  status: string;
  reported?: string | null;
}) {
  const fullLabel = Object.hasOwn(methodLabels, method)
    ? methodLabels[method]
    : "Phương thức chưa xác định";
  return (
    <div className="oms-cell-stack">
      <span
        className="oms-payment-method"
        title={fullLabel}
        aria-label={fullLabel}
      >
        {Object.hasOwn(compactMethodLabels, method)
          ? compactMethodLabels[method]
          : "Chưa xác định"}
      </span>
      <PaymentStatusIndicator value={status} />
      {reported && status === "pending" ? (
        <small className="oms-muted">Khách đã báo chuyển khoản</small>
      ) : null}
    </div>
  );
}

export function OrderList({
  initial,
  filters,
  reviewAfterHours,
  capabilities: initialCapabilities,
}: {
  initial?: OrderListResult;
  filters: OrderFilters;
  reviewAfterHours?: number | null;
  capabilities?: Partial<Record<Permission, boolean>>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const cachedQueries = queryClient.getQueryCache().findAll({ queryKey: adminQueryKeys.orders.all });
  const cachedSearch = cachedQueries
      .filter((query) => query.queryKey[2] === "list")
      .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]?.queryKey[4];
  const [search, setSearch] = useState(() => typeof cachedSearch === "string" ? cachedSearch : "");
  const [debouncedSearch, setDebouncedSearch] = useState(() => typeof cachedSearch === "string" ? cachedSearch : "");
  const lastSearch = useRef("");
  const query = orderFilterQuery(filters);
  const key = `${query}|${search.trim()}`;
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({
    key,
    ids: [],
  });
  if (selection.key !== key) setSelection({ key, ids: [] });
  const selectedIds = selection.key === key ? selection.ids : [];
  const selectAllRef = useRef<HTMLInputElement>(null);
  const change = (patch: Partial<OrderFilters>) => {
    router.replace(
      `/admin/orders?${orderFilterQuery({ ...filters, ...patch, page: patch.page ?? 1 })}`,
      { scroll: false },
    );
  };
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);
  const orderQuery = useQuery({
    queryKey: adminQueryKeys.orders.list(filters, debouncedSearch),
    queryFn: ({ signal }) => orderPost<OrderListResult>({ action: "list", filters: JSON.parse(JSON.stringify(filters)), search: debouncedSearch }, signal),
    initialData: initial,
    staleTime: 10 * 1000,
  });
  const capabilityQuery = useQuery({
    queryKey: adminQueryKeys.orders.capabilities,
    queryFn: async () => {
      const response = await fetch("/api/admin/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "capabilities" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể kiểm tra quyền xử lý đơn hàng.");
      return data as Partial<Record<Permission, boolean>>;
    },
    initialData: initialCapabilities,
    staleTime: 5 * 60 * 1000,
  });
  const capabilities = capabilityQuery.data ?? {};
  const initialDefaults: Pick<OrderListResult, "stats" | "shippingMethods"> & { reviewAfterHours?: number | null } = {
    stats: initial?.stats ?? { created_today: 0, new: 0, confirmed: 0, packing: 0, shipping: 0, delivered_today: 0, delivered_unknown: 0 },
    shippingMethods: initial?.shippingMethods ?? [],
    reviewAfterHours: initial?.reviewAfterHours ?? reviewAfterHours,
  };
  const error = orderQuery.error instanceof Error ? orderQuery.error.message : "";
  const current = search.trim() && search.trim() !== debouncedSearch ? null : orderQuery.data ?? null;
  const total = current?.total ?? 0;
  const pageIds = current?.orders.map((o) => o.id) ?? [];
  const selected = selectedIds.filter((id) => pageIds.includes(id));
  useEffect(() => {
    if (selectAllRef.current)
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < pageIds.length;
  }, [selected.length, pageIds.length]);
  const pages = Math.max(1, Math.ceil(total / filters.pageSize));
  const refresh = () => {
    void orderQuery.refetch();
  };
  const clear = () => {
    setSearch("");
    router.replace("/admin/orders", { scroll: false });
  };
  const chips: Array<{ key: keyof OrderFilters; label: string }> = [
    ...(filters.status
      ? [{ key: "status" as const, label: orderStatusLabels[filters.status] }]
      : []),
    ...(filters.paymentStatus
      ? [
          {
            key: "paymentStatus" as const,
            label: paymentLabels[filters.paymentStatus],
          },
        ]
      : []),
    ...(filters.paymentMethod
      ? [
          {
            key: "paymentMethod" as const,
            label: methodLabels[filters.paymentMethod],
          },
        ]
      : []),
    ...(filters.shippingMethod
      ? [
          {
            key: "shippingMethod" as const,
            label:
              initialDefaults.shippingMethods.find(
                (s) => s.id === filters.shippingMethod,
              )?.name ?? "Vận chuyển",
          },
        ]
      : []),
    ...(filters.from
      ? [{ key: "from" as const, label: `Từ ${filters.from}` }]
      : []),
    ...(filters.to ? [{ key: "to" as const, label: `Đến ${filters.to}` }] : []),
    ...(filters.metric
      ? [{ key: "metric" as const, label: metricLabels[filters.metric] }]
      : []),
  ];
  const stats = current?.stats ?? initialDefaults.stats;
  const statCards: Array<{
    label: string;
    count: number | null;
    patch: Partial<OrderFilters>;
  }> = [
    {
      label: "Đơn hàng hôm nay",
      count: stats.created_today,
      patch: { metric: "created_today" },
    },
    { label: "Chờ xác nhận", count: stats.new, patch: { status: "new" } },
    {
      label: "Chờ đóng gói",
      count: stats.confirmed,
      patch: { status: "confirmed" },
    },
    {
      label: "Đang đóng gói",
      count: stats.packing,
      patch: { status: "packing" },
    },
    {
      label: "Đang giao hàng",
      count: stats.shipping,
      patch: { status: "shipping" },
    },
    {
      label: "Đã giao hôm nay",
      count: stats.delivered_unknown > 0 ? null : stats.delivered_today,
      patch: { metric: "delivered_today" },
    },
  ];
  return (
    <>
      <div className="admin-page-heading oms-list-heading">
        <div>
          <span className="admin-eyebrow">QUẢN TRỊ / ĐƠN HÀNG</span>
          <h1>Quản lý đơn hàng</h1>
          <p>Theo dõi và xử lý đơn hàng của khách hàng</p>
        </div>
        <div className="oms-heading-actions">
          {capabilities["orders.create_store"] ? (
            <Link className="admin-button" href="/admin/orders/new">
              Tạo đơn tại cửa hàng
            </Link>
          ) : null}
          {capabilities["orders.export"] ? (
            <OrderExportButton
              filtered
              filters={filters}
              search={search.trim()}
            />
          ) : null}
          <button
            type="button"
            className="admin-button admin-button--quiet"
            onClick={refresh}
          >
            Làm mới
          </button>
        </div>
      </div>
      <div className="admin-stat-grid oms-stats">
        {statCards.map((card) => (
          <button
            type="button"
            className="admin-stat"
            key={card.label}
            onClick={() => {
              setSearch("");
              router.replace(
                `/admin/orders?${orderFilterQuery({ sort: "newest", page: 1, pageSize: filters.pageSize, ...card.patch })}`,
                { scroll: false },
              );
            }}
          >
            <span className="admin-stat__label">{card.label}</span>
            <strong className="admin-stat__value">{card.count ?? "—"}</strong>
            <small className="admin-stat__hint">
              {card.count === null
                ? "Thiếu mốc giao của đơn lịch sử"
                : "Toàn bộ đơn hàng"}
            </small>
          </button>
        ))}
      </div>
      <section className="admin-card oms-list" aria-label="Danh sách đơn hàng">
        <div
          className="admin-tabs"
          role="navigation"
          aria-label="Trạng thái đơn hàng"
        >
          {[undefined, ...orderStatuses].map((status) => (
            <button
              type="button"
              className={`admin-tab ${filters.status === status ? "is-active" : ""}`}
              key={status ?? "all"}
              aria-current={filters.status === status ? "page" : undefined}
              onClick={() => change({ status })}
            >
              {status ? orderStatusLabels[status] : "Tất cả"}{" "}
              <span>
                (
                {current
                  ? status
                    ? (current.counts[status] ?? 0)
                    : Object.values(current.counts).reduce(
                        (s, n) => s + (n ?? 0),
                        0,
                      )
                  : "…"}
                )
              </span>
            </button>
          ))}
        </div>
        <p className="oms-scope">
          Số lượng trên thẻ trạng thái áp dụng theo tìm kiếm và bộ lọc hiện tại,
          không giới hạn theo trang. Thống kê phía trên tính trên toàn bộ đơn
          hàng theo giờ Việt Nam.
        </p>
        <div className="admin-toolbar">
          <label className="admin-search">
            <span className="visually-hidden">
              Tìm theo mã, tên, điện thoại hoặc email
            </span>
            <input
              type="search"
              maxLength={160}
              autoComplete="off"
              placeholder="Mã đơn, nội dung chuyển khoản, tên…"
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                setSearch(value);
                if (value !== lastSearch.current && filters.page !== 1)
                  change({ page: 1 });
                lastSearch.current = value;
              }}
            />
          </label>
          <select
            className="admin-select"
            aria-label="Trạng thái thanh toán"
            value={filters.paymentStatus ?? ""}
            onChange={(e) =>
              change({ paymentStatus: e.target.value || undefined })
            }
          >
            <option value="">Mọi trạng thái thanh toán</option>
            {Object.entries(paymentLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="admin-select"
            aria-label="Phương thức thanh toán"
            value={filters.paymentMethod ?? ""}
            onChange={(e) =>
              change({ paymentMethod: e.target.value || undefined })
            }
          >
            <option value="">Mọi phương thức thanh toán</option>
            {Object.entries(methodLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {initialDefaults.reviewAfterHours ? (
            <select
              className="admin-select"
              aria-label="Rà soát chuyển khoản"
              value={filters.paymentReview ?? ""}
              onChange={(e) =>
                change({ paymentReview: e.target.value || undefined })
              }
            >
              <option value="">Mọi thời điểm thanh toán</option>
              <option value="due">
                Chuyển khoản cần rà soát · sau {initialDefaults.reviewAfterHours} giờ
              </option>
            </select>
          ) : null}
          <select
            className="admin-select"
            aria-label="Khách báo chuyển khoản"
            value={filters.paymentReported ?? ""}
            onChange={(e) =>
              change({ paymentReported: e.target.value || undefined })
            }
          >
            <option value="">Mọi báo cáo chuyển khoản</option>
            <option value="yes">Khách đã báo · chờ xác minh</option>
          </select>
          <select
            className="admin-select"
            aria-label="Phương thức vận chuyển"
            value={filters.shippingMethod ?? ""}
            onChange={(e) =>
              change({ shippingMethod: e.target.value || undefined })
            }
          >
            <option value="">Mọi phương thức vận chuyển</option>
            {initialDefaults.shippingMethods.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <label className="oms-date-filter">
            Từ ngày
            <input
              className="admin-select"
              type="date"
              value={filters.from ?? ""}
              onChange={(e) => change({ from: e.target.value || undefined })}
            />
          </label>
          <label className="oms-date-filter">
            Đến ngày
            <input
              className="admin-select"
              type="date"
              value={filters.to ?? ""}
              onChange={(e) => change({ to: e.target.value || undefined })}
            />
          </label>
          <select
            className="admin-select"
            aria-label="Sắp xếp"
            value={filters.sort}
            onChange={(e) =>
              change({ sort: e.target.value as OrderFilters["sort"] })
            }
          >
            {Object.entries(sortLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="oms-chips">
          {chips.map((chip) => (
            <button
              type="button"
              key={chip.key}
              onClick={() => change({ [chip.key]: undefined })}
              aria-label={`Bỏ bộ lọc ${chip.label}`}
            >
              {chip.label} ×
            </button>
          ))}
          {search.trim() ? (
            <button type="button" onClick={() => setSearch("")}>
              Tìm kiếm riêng tư ×
            </button>
          ) : null}
          {chips.length || search ? (
            <button type="button" className="oms-text-button" onClick={clear}>
              Xóa bộ lọc
            </button>
          ) : null}
        </div>
        {error ? (
          <p className="oms-error oms-padded" role="alert">
            {error}{" "}
            <button type="button" className="oms-text-button" onClick={refresh}>
              Thử lại
            </button>
          </p>
        ) : null}
        {selected.length ? (
          <OrderBulkActions
            orders={current!.orders.filter((o) => selected.includes(o.id))}
            capabilities={capabilities}
            filters={filters}
            search={search.trim()}
            onClear={() => setSelection({ key, ids: [] })}
            onSuccess={refresh}
          />
        ) : null}
        <div
          className="oms-table-scroll"
          aria-busy={orderQuery.isFetching || (Boolean(search.trim()) && !current && !error)}
          role="region"
          aria-label="Bảng đơn hàng, cuộn ngang để xem thêm"
          tabIndex={0}
        >
          <table className="oms-table">
            <caption className="visually-hidden">Danh sách đơn hàng</caption>
            <OrderTableHead
              selection={
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label="Chọn tất cả đơn hàng trên trang hiện tại"
                  checked={
                    pageIds.length > 0 && selected.length === pageIds.length
                  }
                  disabled={!pageIds.length}
                  onChange={(e) =>
                    setSelection({ key, ids: e.target.checked ? pageIds : [] })
                  }
                />
              }
            />
            <tbody>
              {!current && !error ? (
                <OrderTableSkeletonRows selection />
              ) : !current ? (
                <tr>
                  <td colSpan={7} className="oms-empty">
                    Không thể tải kết quả tìm kiếm.
                  </td>
                </tr>
              ) : current.orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="oms-empty">
                    {filters.page > 1 ? (
                      <>
                        <p>Trang này không có đơn hàng.</p>
                        <button
                          type="button"
                          className="admin-button admin-button--quiet"
                          onClick={() => change({ page: 1 })}
                        >
                          Về trang đầu
                        </button>
                      </>
                    ) : (
                      <>
                        <p>Không có đơn hàng phù hợp.</p>
                        <button
                          type="button"
                          className="oms-text-button"
                          onClick={clear}
                        >
                          Xóa bộ lọc
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                current.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="oms-selection-cell">
                      <input
                        type="checkbox"
                        aria-label={`Chọn đơn ${order.lookup_code}`}
                        checked={selected.includes(order.id)}
                        onChange={(e) =>
                          setSelection({
                            key,
                            ids: e.target.checked
                              ? [...selected, order.id]
                              : selected.filter((id) => id !== order.id),
                          })
                        }
                      />
                    </td>
                    <td>
                      <div className="oms-cell-stack">
                        <div className="oms-reference-group">
                          <Link
                            prefetch={false}
                            className="oms-reference"
                            title={order.lookup_code}
                            aria-label={order.lookup_code}
                            href={`/admin/orders/${order.id}?${query}`}
                          >
                            {shortOrderReference(order.lookup_code)}
                          </Link>
                          <CopyReference code={order.lookup_code} />
                        </div>
                        <time
                          className="oms-cell-secondary"
                          dateTime={order.created_at}
                        >
                          {omsDate.format(new Date(order.created_at))}
                        </time>
                      </div>
                    </td>
                    <td>
                      <div className="oms-cell-stack">
                        <strong
                          className="oms-cell-name"
                          title={order.customer_name}
                        >
                          {order.customer_name}
                        </strong>
                        <span className="oms-cell-secondary">
                          {order.phone || "Chưa có số điện thoại"}
                        </span>
                        <small className="oms-customer-type">
                          {order.is_guest ? "Khách vãng lai" : "Đã đăng ký"}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="oms-cell-stack">
                        <span className="oms-money">
                          {currency.format(order.total)}
                        </span>
                        <span className="oms-cell-secondary oms-item-count">
                          {order.item_count} mặt hàng · {order.quantity} SP
                        </span>
                      </div>
                    </td>
                    <td>
                      <OrderPaymentCell
                        method={order.payment_method}
                        status={order.payment_status}
                        reported={order.payment_reported_at}
                      />
                    </td>
                    <td>
                      <div className="oms-cell-stack">
                        <StatusBadge value={order.status} compact />
                        {order.shipping_name ? (
                          <span
                            className="oms-shipping oms-cell-secondary"
                            title={order.shipping_name}
                            aria-label={order.shipping_name}
                          >
                            <span className="oms-shipping__name">
                              {order.shipping_name.replace(
                                /^Giao hàng\s+/iu,
                                "Giao ",
                              )}
                            </span>
                            {/thử nghiệm|\btest\b|experimental/iu.test(
                              order.shipping_name,
                            ) ? (
                              <small className="oms-shipping__test">
                                Thử nghiệm
                              </small>
                            ) : null}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="oms-actions-cell">
                      <OrderActions
                        compact
                        order={order}
                        capabilities={capabilities}
                        detailHref={`/admin/orders/${order.id}?${query}`}
                        onSuccess={refresh}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-pagination">
          <span>
            {current
              ? `${total} đơn hàng · Trang ${filters.page}/${pages}`
              : "Đang tải…"}
          </span>
          <label>
            Số dòng{" "}
            <select
              className="admin-select"
              value={filters.pageSize}
              onChange={(e) => change({ pageSize: Number(e.target.value) })}
            >
              {[20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="oms-pagination-actions">
            <button
              type="button"
              className="admin-button admin-button--quiet"
              disabled={filters.page === 1 || !current}
              onClick={() => change({ page: filters.page - 1 })}
            >
              Trang trước
            </button>
            <button
              type="button"
              className="admin-button admin-button--quiet"
              disabled={filters.page >= pages || !current}
              onClick={() => change({ page: filters.page + 1 })}
            >
              Trang sau
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
