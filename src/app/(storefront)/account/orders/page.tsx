import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Breadcrumb } from "@/components/breadcrumb";
import { CustomerAvatar } from "@/components/auth/customer-identity";
import { OrderItemImage } from "@/components/shopping/order-item-image";
import { Icon } from "@/components/ui/icon";
import { customerDisplay } from "@/lib/auth/server";
import { customerOrders } from "@/lib/account/orders";
import { currency } from "@/lib/format";
import {
  orderDate,
  orderStatuses,
  orderStatusLabels,
  ordersPath,
} from "@/lib/orders";

export const metadata: Metadata = {
  title: "Đơn hàng của tôi | VOLT Store",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const status =
    typeof params.status === "string" &&
    orderStatuses.some((value) => value === params.status)
      ? params.status
      : "all";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const requestedPage =
    typeof params.page === "string" && /^\d{1,6}$/.test(params.page)
      ? Number(params.page)
      : 1;
  const page = Math.max(1, requestedPage);
  const { customer, orders, images, counts, total, matched, pageSize } =
    await customerOrders({ status, q, page });
  const identity = customerDisplay(customer);
  const processing = counts.new + counts.confirmed + counts.shipping;
  const pages = Math.max(1, Math.ceil(matched / pageSize));
  const filtered = status !== "all" || Boolean(q);

  return (
    <main id="main-content" className="account-orders-page">
      <div className="container">
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Tài khoản", href: "/account/profile" },
            { label: "Đơn hàng của tôi" },
          ]}
        />
        <div className="account-orders-layout">
          <aside className="orders-sidebar" aria-label="Tài khoản của bạn">
            <div className="orders-sidebar__identity">
              <CustomerAvatar {...identity} />
              <div>
                <span>Xin chào,</span>
                <strong>{identity.name}</strong>
              </div>
            </div>
            <nav className="orders-account-nav" aria-label="Quản lý tài khoản">
              <Link href="/account/profile">
                <Icon name="user" size={19} />
                Thông tin tài khoản
              </Link>
              <Link href="/account/orders" aria-current="page">
                <Icon name="shopping-bag" size={19} />
                Đơn hàng của tôi
                <Icon name="chevron-right" size={15} />
              </Link>
              <Link href="/account/sourcing"><Icon name="cpu" size={19} />Yêu cầu tìm linh kiện</Link>
            </nav>
            <div className="orders-sidebar__support">
              <span className="orders-support-icon">
                <Icon name="headphones" size={22} />
              </span>
              <strong>VOLT Store luôn sẵn sàng</strong>
              <p>
                Cần hỗ trợ về đơn hàng?
                <br />
                Liên hệ để chúng mình giúp bạn.
              </p>
              <a href="mailto:dienpromax@no1.ultra">
                Liên hệ hỗ trợ
                <Icon name="arrow-up-right" size={15} />
              </a>
            </div>
          </aside>

          <div className="orders-main">
            <header className="orders-heading">
              <div>
                <p className="eyebrow">GÓC CỦA BẠN</p>
                <h1>
                  Đơn hàng của tôi<span>.</span>
                </h1>
                <p>Theo dõi hành trình những linh kiện cho dự án tiếp theo.</p>
              </div>
              <Link className="button shopping-outline" href="/products">
                Tiếp tục mua sắm
                <Icon name="arrow-right" size={16} />
              </Link>
            </header>

            <div
              className="orders-overview"
              role="group"
              aria-label="Tổng quan đơn hàng"
            >
              <div>
                <span className="orders-stat-icon">
                  <Icon name="shopping-bag" size={21} />
                </span>
                <dl>
                  <dt>Tổng đơn hàng</dt>
                  <dd>{total.toLocaleString("vi-VN")}</dd>
                </dl>
              </div>
              <div>
                <span className="orders-stat-icon orders-stat-icon--processing">
                  <Icon name="truck" size={22} />
                </span>
                <dl>
                  <dt>Đang xử lý & giao</dt>
                  <dd>{processing.toLocaleString("vi-VN")}</dd>
                </dl>
              </div>
              <div>
                <span className="orders-stat-icon orders-stat-icon--delivered">
                  <Icon name="check" size={22} />
                </span>
                <dl>
                  <dt>Đã giao thành công</dt>
                  <dd>{counts.delivered.toLocaleString("vi-VN")}</dd>
                </dl>
              </div>
            </div>

            <section className="orders-history" aria-label="Danh sách đơn hàng">
              <div className="orders-filters">
                <nav
                  className="orders-status-nav"
                  aria-label="Lọc trạng thái đơn hàng"
                >
                  {["all", ...orderStatuses].map((value) => (
                    <Link
                      key={value}
                      href={ordersPath({ status: value, q })}
                      scroll={false}
                      aria-current={status === value ? "page" : undefined}
                    >
                      {value === "all" ? "Tất cả" : orderStatusLabels[value]}
                      <span>
                        {value === "all"
                          ? total
                          : counts[value as keyof typeof counts]}
                      </span>
                    </Link>
                  ))}
                </nav>
                <div className="orders-search-row">
                  <Form
                    action="/account/orders"
                    className="orders-search"
                    role="search"
                    scroll={false}
                  >
                    {status !== "all" ? (
                      <input type="hidden" name="status" value={status} />
                    ) : null}
                    <Icon name="search" size={18} />
                    <label className="visually-hidden" htmlFor="order-search">
                      Tìm theo mã đơn hàng hoặc tên sản phẩm
                    </label>
                    <input
                      key={q}
                      id="order-search"
                      type="search"
                      name="q"
                      defaultValue={q}
                      maxLength={100}
                      placeholder="Tìm theo mã đơn hàng hoặc tên sản phẩm..."
                    />
                    <button type="submit">Tìm kiếm</button>
                  </Form>
                  <span className="orders-sort">
                    <Icon name="sliders" size={15} />
                    Mới nhất trước
                  </span>
                </div>
              </div>

              <div className="orders-results-label" role="status">
                <p>
                  {filtered ? (
                    <>
                      <strong>{matched}</strong> đơn hàng phù hợp
                      {q ? <> với “{q}”</> : null}
                    </>
                  ) : (
                    <>
                      Bạn có <strong>{total}</strong> đơn hàng
                    </>
                  )}
                </p>
                {filtered ? (
                  <Link href="/account/orders" scroll={false}>
                    Xóa bộ lọc
                    <Icon name="close" size={13} />
                  </Link>
                ) : (
                  <span>Nhấn vào đơn để xem chi tiết</span>
                )}
              </div>

              {orders.length ? (
                <div className="orders-list">
                  {orders.map((order) => {
                    const quantity = order.order_items.reduce(
                      (sum, item) => sum + item.quantity,
                      0,
                    );
                    return (
                      <article
                        className="customer-order-card"
                        key={order.id}
                        aria-labelledby={`order-${order.id}`}
                      >
                        <header className="customer-order-card__header">
                          <div className="customer-order-card__reference">
                            <span className="customer-order-card__box">
                              <Icon name="box" size={18} />
                            </span>
                            <h2
                              id={`order-${order.id}`}
                              title={order.lookup_code}
                            >
                              {order.lookup_code.length > 20
                                ? `MM-…${order.lookup_code.slice(-8)}`
                                : order.lookup_code}
                            </h2>
                            <span className="customer-order-card__date">
                              Đặt ngày{" "}
                              <time dateTime={order.created_at}>
                                {orderDate.format(new Date(order.created_at))}
                              </time>
                            </span>
                          </div>
                          <span
                            className={`order-status-badge order-status-badge--${order.status}`}
                          >
                            <span className="orders-status-dot" />
                            {orderStatusLabels[order.status] ?? "Đang cập nhật"}
                          </span>
                        </header>
                        <ul className="customer-order-items">
                          {order.order_items.slice(0, 2).map((item) => (
                            <li key={item.id}>
                              <OrderItemImage
                                src={
                                  (item.variant_id
                                    ? images[item.variant_id]
                                    : undefined) ??
                                  (item.product_id
                                    ? images[item.product_id]
                                    : undefined)
                                }
                                alt={item.product_name}
                              />
                              <div className="customer-order-item__info">
                                <h3>{item.product_name}</h3>
                                <p>
                                  {item.variant_name &&
                                  item.variant_name.toLocaleLowerCase("vi") !==
                                    "mặc định" ? (
                                    <>
                                      {item.variant_name}
                                      <span aria-hidden="true"> · </span>
                                    </>
                                  ) : null}
                                  Số lượng: {item.quantity}
                                </p>
                              </div>
                              <strong className="customer-order-item__price">
                                {currency.format(item.price * item.quantity)}
                              </strong>
                            </li>
                          ))}
                        </ul>
                        {order.order_items.length > 2 ? (
                          <p className="customer-order-card__more">
                            + {order.order_items.length - 2} mặt hàng khác trong
                            đơn
                          </p>
                        ) : null}
                        <footer className="customer-order-card__footer">
                          <span
                            className={`orders-payment${order.payment_status === "paid" ? " orders-payment--paid" : ""}`}
                          >
                            <Icon
                              name={
                                order.payment_status === "paid"
                                  ? "shield-check"
                                  : "credit-card"
                              }
                              size={15}
                            />
                            {order.payment_status === "paid"
                              ? "Đã thanh toán"
                              : order.payment_status === "failed"
                                ? "Thanh toán thất bại"
                                : order.payment_method === "cod"
                                  ? "Thanh toán khi nhận hàng"
                                  : "Chờ thanh toán"}
                          </span>
                          <div className="customer-order-card__total">
                            <span>
                              {quantity} sản phẩm · Tổng tiền
                              <strong>{currency.format(order.total)}</strong>
                            </span>
                            <Link
                              className="customer-order-card__link"
                              href={`/orders/${encodeURIComponent(order.lookup_code)}`}
                              aria-label={`Xem chi tiết đơn hàng ${order.lookup_code}`}
                            >
                              Xem chi tiết
                              <Icon name="arrow-right" size={15} />
                            </Link>
                          </div>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="orders-empty">
                  <span>
                    <Icon
                      name={filtered ? "search" : "shopping-bag"}
                      size={32}
                    />
                  </span>
                  <h2>
                    {filtered
                      ? "Không tìm thấy đơn hàng"
                      : page > 1
                        ? "Trang này chưa có đơn hàng"
                        : "Đơn hàng đầu tiên đang chờ bạn"}
                  </h2>
                  <p>
                    {filtered
                      ? "Thử tìm bằng mã đơn, tên sản phẩm khác hoặc thay đổi bộ lọc."
                      : page > 1
                        ? "Quay về trang đầu để xem các đơn hàng của bạn."
                        : "Khám phá linh kiện, bắt đầu dự án mới. Các đơn hàng bạn đặt khi đăng nhập sẽ xuất hiện tại đây."}
                  </p>
                  <Link
                    className="button button--primary"
                    href={
                      filtered || page > 1 ? "/account/orders" : "/products"
                    }
                  >
                    {filtered || page > 1
                      ? "Xem tất cả đơn hàng"
                      : "Khám phá sản phẩm"}
                    <Icon name="arrow-right" size={16} />
                  </Link>
                </div>
              )}

              {matched > pageSize || page > 1 ? (
                <nav
                  className="orders-pagination"
                  aria-label="Phân trang đơn hàng"
                >
                  <p>
                    {orders.length
                      ? `${(page - 1) * pageSize + 1}–${(page - 1) * pageSize + orders.length} trong ${matched} đơn hàng`
                      : `Trang ${page}`}
                  </p>
                  <div>
                    {page > 1 ? (
                      <Link
                        className="orders-page-button"
                        href={ordersPath({ status, q, page: page - 1 })}
                        scroll={false}
                      >
                        ← Trước
                      </Link>
                    ) : (
                      <span className="orders-page-button" aria-disabled="true">
                        ← Trước
                      </span>
                    )}
                    <span className="orders-page-current" aria-current="page">
                      {page} / {pages}
                    </span>
                    {page < pages ? (
                      <Link
                        className="orders-page-button"
                        href={ordersPath({ status, q, page: page + 1 })}
                        scroll={false}
                      >
                        Sau →
                      </Link>
                    ) : (
                      <span className="orders-page-button" aria-disabled="true">
                        Sau →
                      </span>
                    )}
                  </div>
                </nav>
              ) : null}
            </section>
            <p className="orders-security-note">
              <Icon name="shield-check" size={15} />
              Thông tin đơn hàng chỉ hiển thị với tài khoản đã đặt hàng.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
