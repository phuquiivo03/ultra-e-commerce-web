"use client";
import { useEffect, useState } from "react";
import { ShopZaloSupportLink } from "@/components/zalo-support-link";
import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import { currency } from "@/lib/format";
import {
  mockVerificationCode,
  orderLabels,
  paymentLabels,
  paymentMethods,
  type OrderStatus,
  type PaymentStatus,
} from "@/data/shopping/config";
import {
  retryMockPayment,
  simulateOrderStatus,
  simulatePayment,
} from "@/lib/mock-shopping-service";
import type { MockOrder } from "@/lib/shopping";
import { mockOrderFixtures } from "@/data/shopping/mock-orders";
import { CopyButton } from "@/components/product-detail/copy-button";

const date = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
function OrderSummary({ order }: { order: MockOrder }) {
  return (
    <section className="shopping-card order-summary">
      <h2>Chi tiết đơn hàng</h2>
      <ul className="order-items">
        {order.items.map((item) => (
          <li key={item.productId}>
            <div>
              <Link
                className="shopping-product-link"
                href={item.href ?? "/products"}
              >
                {item.name}
              </Link>
              {item.sku || item.variant ? (
                <small>{[item.sku && `SKU: ${item.sku}`, item.variant].filter(Boolean).join(" · ")}</small>
              ) : null}
              <small>
                {item.quantity} × {currency.format(item.unitPrice)}
              </small>
            </div>
            <strong>{currency.format(item.subtotal)}</strong>
          </li>
        ))}
      </ul>
      <p className="shopping-total-row">
        Tạm tính <strong>{currency.format(order.subtotal)}</strong>
      </p>
      <p className="shopping-total-row">
        Giảm giá {order.coupon ? `(${order.coupon})` : ""}
        <strong>−{currency.format(order.discount)}</strong>
      </p>
      <p className="shopping-total-row">
        Vận chuyển <strong>{currency.format(order.shippingFee)}</strong>
      </p>
      <p className="shopping-total-row shopping-grand-total">
        Tổng đơn hàng <strong>{currency.format(order.total)}</strong>
      </p>
    </section>
  );
}
function OrderFacts({ order }: { order: MockOrder }) {
  return (
    <dl className="order-facts">
      <div>
        <dt>Mã đơn hàng</dt>
        <dd>
          <b>{order.id}</b>{" "}
          <CopyButton text={order.id} label="Chép mã đơn hàng" />
        </dd>
      </div>
      <div>
        <dt>Ngày đặt</dt>
        <dd>{date(order.createdAt)}</dd>
      </div>
      <div>
        <dt>Trạng thái đơn</dt>
        <dd>{orderLabels[order.status]}</dd>
      </div>
      <div>
        <dt>Thanh toán</dt>
        <dd>
          {
            paymentMethods.find((method) => method.id === order.paymentMethod)
              ?.name
          }
        </dd>
      </div>
      <div>
        <dt>Trạng thái thanh toán</dt>
        <dd>{paymentLabels[order.paymentStatus]}</dd>
      </div>
      <div>
        <dt>Vận chuyển</dt>
        <dd>
          {order.shippingName} · {order.estimate} (mẫu)
        </dd>
      </div>
    </dl>
  );
}
function MissingOrder({ ready }: { ready: boolean }) {
  return (
    <main id="main-content" className="shopping-page container">
      <div className="shopping-card shopping-empty">
        <h1>{ready ? "Không tìm thấy đơn hàng" : "Đang tìm đơn hàng…"}</h1>
        <p>
          {ready
            ? "Đơn mô phỏng không có trên trình duyệt này hoặc bộ nhớ đã bị xóa. Giỏ hàng hiện tại vẫn được giữ. Bạn có thể tra cứu lại hoặc tạo đơn mẫu mới."
            : "Đang đọc dữ liệu cục bộ."}
        </p>
        <Link className="button button--primary" href="/track-order">
          Tra cứu đơn hàng
        </Link>
        <Link className="text-link" href="/cart">
          Trở lại giỏ hàng
        </Link>
      </div>
    </main>
  );
}
export function OrderConfirmation({ id }: { id: string }) {
  const { ready, orders } = useStorefront();
  const order = orders.find((item) => item.id === id);
  if (!ready || !order) return <MissingOrder ready={ready} />;
  return (
    <main className="shopping-page order-page container" id="main-content">
      <section className="order-confirmation">
        <span className="order-success-icon">
          <Icon name="check" size={30} />
        </span>
        <p className="eyebrow">VOLT Store · ĐƠN HÀNG MÔ PHỎNG</p>
        <h1>
          {order.status === "cancelled"
            ? "Đơn hàng đã hủy"
            : order.paymentStatus === "paid"
              ? "Thanh toán thành công!"
              : "Đã tiếp nhận đơn hàng!"}
        </h1>
        <p>Cảm ơn bạn đã lựa chọn VOLT Store.</p>
        <p>
          {order.paymentMethod === "cod" && order.paymentStatus !== "paid"
            ? "Đơn đang chờ xác nhận. Thanh toán khi nhận hàng; chưa thu tiền."
            : paymentLabels[order.paymentStatus]}
        </p>
        <div className="shopping-actions">
          <Link className="button button--primary" href={`/orders/${id}`}>
            Theo dõi đơn hàng
          </Link>
          <Link className="button shopping-outline" href="/products">
            Tiếp tục mua sắm
          </Link>
        </div>
      </section>
      <div className="shopping-layout">
        <OrderSummary order={order} />
        <section className="shopping-card checkout-section">
          <h2>Thông tin đơn hàng</h2>
          <OrderFacts order={order} />
          <p className="shopping-muted">
            Tra cứu mô phỏng: {order.id} · mã xác minh{" "}
            <b>{mockVerificationCode}</b>. Dữ liệu đơn chỉ có trên trình duyệt
            này; thông tin người nhận không được lưu.
          </p>
          {order.paymentMethod !== "cod" &&
          order.paymentStatus !== "paid" &&
          order.status !== "cancelled" ? (
            <Link
              className="button button--primary"
              href={`/checkout/payment/${id}`}
            >
              Tiếp tục thanh toán
            </Link>
          ) : null}
        </section>
      </div>
    </main>
  );
}
export function PaymentPage({ id }: { id: string }) {
  const { orders, ready, updateOrder } = useStorefront();
  const router = useRouter();
  const order = orders.find((item) => item.id === id);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (
      !order ||
      order.paymentMethod === "cod" ||
      order.paymentStatus === "paid" ||
      order.paymentStatus === "expired" ||
      order.status === "cancelled"
    )
      return;
    const remaining = new Date(order.paymentDeadline).getTime() - Date.now();
    const timer = window.setTimeout(
      () => updateOrder({ ...order, paymentStatus: "expired" }),
      Math.max(0, remaining),
    );
    return () => window.clearTimeout(timer);
  }, [order, updateOrder]);
  if (!ready || !order) return <MissingOrder ready={ready} />;
  const simulate = (status: PaymentStatus) => {
    const next = simulatePayment(order, status);
    updateOrder(next);
    setMessage(
      next.paymentStatus === "failed"
        ? "Thanh toán mô phỏng thất bại. Đơn đã được giữ nguyên; thử lại trên cùng mã đơn."
        : next.paymentStatus === "cancelled"
          ? "Bạn đã hủy lượt thanh toán. Đơn hàng vẫn tồn tại, bạn có thể thanh toán lại."
          : next.paymentStatus === "expired"
            ? "Phiên thanh toán đã hết hạn. Gia hạn bằng nút thử lại; không tạo đơn mới."
            : paymentLabels[next.paymentStatus],
    );
    if (next.paymentStatus === "paid") router.push(`/checkout/success/${id}`);
  };
  const retryable = ["failed", "cancelled", "expired"].includes(
    order.paymentStatus,
  );
  const active =
    !retryable &&
    order.paymentStatus !== "paid" &&
    order.status !== "cancelled" &&
    order.paymentMethod !== "cod";
  return (
    <main className="shopping-page payment-page container" id="main-content">
      <p className="eyebrow">THANH TOÁN MÔ PHỎNG</p>
      <h1>
        {order.paymentMethod === "bank_transfer"
          ? "Hướng dẫn chuyển khoản"
          : "Thanh toán đơn hàng"}
      </h1>
      <p className="shopping-demo-note">
        Không thu tiền. Không có tài khoản ngân hàng hoặc cổng thanh toán thật.
      </p>
      <div className="shopping-layout">
        <section className="shopping-card checkout-section">
          <h2>Đơn {id}</h2>
          <p className="payment-amount">{currency.format(order.total)}</p>
          <p className="payment-status" role="status">
            <Icon
              name={order.paymentStatus === "paid" ? "check" : "credit-card"}
              size={20}
            />
            {paymentLabels[order.paymentStatus]}
          </p>
          {order.paymentMethod === "bank_transfer" ? (
            <>
              <div
                className="mock-qr"
                aria-label="Vị trí mã QR minh họa, không thể quét"
              >
                <Icon name="credit-card" size={40} />
                <strong>QR MẪU</strong>
                <span>Không thể quét / chuyển tiền</span>
              </div>
              <p>
                Nội dung chuyển khoản mẫu: <b>DEMO {id}</b>{" "}
                <CopyButton text={`DEMO ${id}`} label="Chép nội dung mẫu" />
              </p>
              <p>
                Số tiền: {currency.format(order.total)}{" "}
                <CopyButton text={String(order.total)} label="Chép số tiền" />
              </p>
              <p className="shopping-muted">
                Không cung cấp tài khoản nhận tiền trong bản mô phỏng.
              </p>
              {active ? (
                <button
                  className="button shopping-outline"
                  type="button"
                  disabled={order.paymentStatus === "verifying"}
                  onClick={() => {
                    simulate("verifying");
                    setMessage(
                      "Đã ghi nhận yêu cầu xác minh mẫu. Việc nhấn nút không xác nhận thanh toán thành công.",
                    );
                  }}
                >
                  Tôi đã chuyển khoản (mô phỏng)
                </button>
              ) : null}
            </>
          ) : null}
          {order.paymentMethod !== "cod" ? (
            <p className="shopping-muted">
              Hạn thanh toán mẫu: {date(order.paymentDeadline)}
            </p>
          ) : null}
          {message ? (
            <p className="shopping-warning" role="status">
              {message}
            </p>
          ) : null}
          {retryable && order.status !== "cancelled" ? (
            <>
              <p>Đơn {id} được giữ nguyên. Thử lại không tạo đơn trùng.</p>
              <button
                className="button button--primary"
                type="button"
                onClick={() => {
                  updateOrder(retryMockPayment(order));
                  setMessage("Đã mở lại thanh toán cho cùng đơn hàng.");
                }}
              >
                Thử thanh toán lại
              </button>
            </>
          ) : null}
          {order.paymentStatus === "paid" || order.paymentMethod === "cod" ? (
            <Link
              className="button button--primary"
              href={`/checkout/success/${id}`}
            >
              Xem xác nhận đơn hàng
            </Link>
          ) : null}
          {active ? (
            <details className="shopping-simulation" open>
              <summary>Công cụ mô phỏng kết quả thanh toán</summary>
              <p>Các nút này chỉ thay đổi trạng thái minh họa cho đơn {id}.</p>
              <div className="shopping-actions">
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => simulate("paid")}
                >
                  Mô phỏng thành công
                </button>
                <button
                  className="button shopping-outline"
                  type="button"
                  onClick={() => simulate("failed")}
                >
                  Mô phỏng thất bại
                </button>
                <button
                  className="button shopping-outline"
                  type="button"
                  onClick={() => simulate("cancelled")}
                >
                  Hủy thanh toán
                </button>
                <button
                  className="button shopping-outline"
                  type="button"
                  onClick={() => simulate("pending")}
                >
                  Chờ thanh toán
                </button>
                <button
                  className="button shopping-outline"
                  type="button"
                  onClick={() => simulate("expired")}
                >
                  Hết hạn thanh toán
                </button>
              </div>
            </details>
          ) : null}
          <p>
            <Link className="text-link" href={`/orders/${id}`}>
              Xem chi tiết và theo dõi đơn →
            </Link>
          </p>
        </section>
        <OrderSummary order={order} />
      </div>
    </main>
  );
}
export function TrackOrderPage({ id }: { id?: string }) {
  const { orders, ready, updateOrder } = useStorefront();
  const [lookupId, setLookupId] = useState(id ?? "");
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState("");
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);
  const order = verified
    ? orders.find((item) => item.id === verified)
    : undefined;
  const stages: OrderStatus[] = [
    "pending_confirmation",
    "confirmed",
    "processing",
    "shipping",
    "delivered",
  ];
  const stage = order ? stages.indexOf(order.status) : -1;
  return (
    <main id="main-content" className="shopping-page tracking-page container">
      <nav className="shopping-breadcrumb" aria-label="Đường dẫn">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Theo dõi đơn hàng</span>
      </nav>
      <div className="shopping-page-heading">
        <div>
          <p className="eyebrow">THEO DÕI LINH KIỆN CỦA BẠN</p>
          <h1>Tra cứu đơn hàng</h1>
        </div>
        <Icon name="truck" size={32} />
      </div>
      <p className="shopping-demo-note">
        Tra cứu dữ liệu cục bộ · Mã xác minh mẫu: <b>{mockVerificationCode}</b>.
        Đây là bước minh họa, không phải xác thực truy cập đơn hàng thực tế.
      </p>
      <form
        className="shopping-card order-lookup"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          if (searching || !ready) return;
          setSearching(true);
          setError("");
          setVerified("");
          await Promise.resolve();
          const normalized = lookupId.trim().toUpperCase();
          if (!normalized)
            setError(
              "Nhập mã đơn hàng cần tìm. Giỏ hàng hiện tại vẫn được giữ.",
            );
          else if (code.trim().toUpperCase() !== mockVerificationCode)
            setError(
              `Mã xác minh chưa đúng. Dùng mã minh họa ${mockVerificationCode}; giỏ hàng không bị thay đổi.`,
            );
          else if (!orders.some((item) => item.id === normalized))
            setError(
              "Không tìm thấy đơn trên trình duyệt này. Kiểm tra mã đơn hoặc tạo đơn mẫu mới; giỏ hàng vẫn được giữ.",
            );
          else setVerified(normalized);
          setSearching(false);
        }}
      >
        <div className="checkout-field">
          <label htmlFor="order-lookup-id">Mã đơn hàng</label>
          <input
            id="order-lookup-id"
            value={lookupId}
            onChange={(event) => setLookupId(event.target.value)}
            placeholder="MM-XXXXXXXX"
            required
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "lookup-error" : undefined}
          />
        </div>
        <div className="checkout-field">
          <label htmlFor="order-code">Mã xác minh mô phỏng</label>
          <input
            id="order-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={mockVerificationCode}
            required
          />
        </div>
        <button
          className="button button--primary"
          type="submit"
          disabled={!ready || searching}
        >
          {!ready || searching ? "Đang tra cứu…" : "Tra cứu đơn hàng"}
        </button>
        {error ? (
          <p id="lookup-error" className="field-error" role="alert">
            ! {error}
          </p>
        ) : null}
      </form>
      {!order && ready ? (
        <details className="shopping-simulation">
          <summary>Đơn mẫu trên trình duyệt này ({orders.length})</summary>
          <p>
            Có thể nạp 5 ví dụ để thử tra cứu: đã thanh toán, chờ thanh toán,
            thất bại, đã hủy và đã giao.
          </p>
          <button
            type="button"
            className="button shopping-outline"
            onClick={() => mockOrderFixtures.forEach(updateOrder)}
          >
            Nạp đơn hàng minh họa
          </button>
          {orders.length ? (
            <ul>
              {orders.map((item) => (
                <li key={item.id}>
                  <button
                    className="shopping-text-button"
                    type="button"
                    onClick={() => {
                      setLookupId(item.id);
                      setCode(mockVerificationCode);
                    }}
                  >
                    {item.id} · {orderLabels[item.status]}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              Chưa có đơn mẫu.{" "}
              <Link className="text-link" href="/products">
                Chọn linh kiện và hoàn tất thanh toán
              </Link>{" "}
              để bắt đầu.
            </p>
          )}
        </details>
      ) : null}
      {order ? (
        <div className="shopping-layout order-tracking-results">
          <div className="checkout-sections">
            <section className="shopping-card checkout-section">
              <h2>Hành trình đơn {order.id}</h2>
              {order.status === "cancelled" ? (
                <p className="shopping-warning">
                  Đơn hàng đã hủy. {paymentLabels[order.paymentStatus]}. Liên hệ
                  hỗ trợ nếu cần thông tin thêm.
                </p>
              ) : (
                <ol className="order-timeline">
                  {stages.map((status, index) => (
                    <li
                      key={status}
                      className={
                        index < stage
                          ? "is-complete"
                          : index === stage
                            ? "is-current"
                            : ""
                      }
                      aria-current={index === stage ? "step" : undefined}
                    >
                      <span className="timeline-dot">
                        {index < stage ? "✓" : index === stage ? "●" : "○"}
                      </span>
                      <div>
                        <strong>{orderLabels[status]}</strong>
                        <small>
                          {index === 0
                            ? date(order.createdAt)
                            : index < stage
                              ? "Đã hoàn tất (mô phỏng)"
                              : index === stage
                                ? "Trạng thái hiện tại"
                                : "Đang chờ"}
                        </small>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              <OrderFacts order={order} />
              {order.paymentMethod !== "cod" &&
              order.paymentStatus !== "paid" &&
              order.status !== "cancelled" ? (
                <Link
                  className="button button--primary"
                  href={`/checkout/payment/${order.id}`}
                >
                  Tiếp tục thanh toán
                </Link>
              ) : null}
              <ShopZaloSupportLink className="text-link">
                <Icon name="headphones" size={16} /> Hỗ trợ qua Zalo
              </ShopZaloSupportLink>
            </section>
            <details className="shopping-simulation">
              <summary>Công cụ mô phỏng trạng thái đơn hàng</summary>
              <label htmlFor="mock-order-status">Trạng thái minh họa</label>
              <select
                id="mock-order-status"
                value={order.status}
                onChange={(event) =>
                  updateOrder(
                    simulateOrderStatus(
                      order,
                      event.target.value as OrderStatus,
                    ),
                  )
                }
              >
                {[...stages, "cancelled" as const].map((status) => (
                  <option key={status} value={status}>
                    {orderLabels[status]}
                  </option>
                ))}
              </select>
            </details>
          </div>
          <OrderSummary order={order} />
        </div>
      ) : null}
    </main>
  );
}
