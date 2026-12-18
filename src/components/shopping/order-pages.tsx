"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import { currency } from "@/lib/format";
import { formatDeliveryAddress } from "@/lib/delivery-address";
import { orderStatusLabels as statusLabels } from "@/lib/orders";
import { OrderItemImage } from "./order-item-image";
import {
  lookupOrder,
  cancelOrder,
  type OrderSummary,
} from "@/lib/checkout-client";

import { BankTransferPayment } from "./bank-transfer-payment";

const DemoConfirmation = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.OrderConfirmation),
);
const DemoPayment = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.PaymentPage),
);
const DemoTracking = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.TrackOrderPage),
);

const statusDescriptions: Record<string, string> = {
  new: "Đơn hàng đã được ghi nhận và đang chờ cửa hàng xác nhận.",
  confirmed: "Cửa hàng đã xác nhận đơn hàng và đang chuẩn bị giao.",
  packing: "Cửa hàng đang đóng gói đơn hàng để bàn giao vận chuyển.",
  shipping: "Đơn hàng đang trên đường đến địa chỉ nhận hàng.",
  delivered: "Đơn hàng đã được giao.",
  cancelled: "Đơn hàng đã được hủy và sẽ không tiếp tục giao hàng.",
};
const progressSteps = [
  "Đã đặt hàng",
  "Đã xác nhận",
  "Đang đóng gói",
  "Đang giao",
  "Đã giao",
];
const dateTime = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));

function OrderReference({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  return (
    <div className="order-reference">
      <span className="order-reference__label">Mã đơn hàng</span>
      <div className="order-reference__value">
        <code title={code}>{code}</code>
        <button
          className="order-reference__copy"
          type="button"
          aria-label="Sao chép mã đơn hàng"
          title="Sao chép mã đơn hàng"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setMessage("Đã sao chép mã đơn hàng");
            } catch {
              setMessage(
                "Không thể sao chép mã đơn hàng. Vui lòng sao chép thủ công.",
              );
            }
          }}
        >
          <Icon name="copy" size={16} />
        </button>
      </div>
      <details className="order-reference__full">
        <summary>Xem mã đầy đủ</summary>
        <code>{code}</code>
      </details>
      <span className="visually-hidden" role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}

function OrderStatusTimeline({ order }: { order: OrderSummary }) {
  const cancelled = order.status === "cancelled";
  const currentIndex = Math.max(
    0,
    ["new", "confirmed", "packing", "shipping", "delivered"].indexOf(
      order.status,
    ),
  );
  return (
    <section
      className="shopping-card order-panel order-status-panel"
      aria-labelledby="order-status-title"
    >
      <div className="order-panel__heading">
        <div>
          <p className="eyebrow">TIẾN TRÌNH ĐƠN HÀNG</p>
          <h2 id="order-status-title">Trạng thái đơn hàng</h2>
        </div>
        <span
          className={`order-status-badge order-status-badge--${cancelled ? "cancelled" : order.status}`}
        >
          {statusLabels[order.status] ?? "Đang cập nhật"}
        </span>
      </div>
      <p className="order-status-description">
        {statusDescriptions[order.status] ??
          "Trạng thái đơn hàng sẽ được cập nhật tại đây."}
      </p>
      {cancelled ? (
        <div className="order-cancelled-state" role="status">
          <Icon name="close" size={19} />
          <div>
            <strong>Đơn hàng đã hủy</strong>
            <span>
              {order.cancellationReason ??
                "Đơn hàng sẽ không tiếp tục được giao."}
            </span>
            {order.cancelledAt ? (
              <small>
                <time dateTime={order.cancelledAt}>
                  {dateTime(order.cancelledAt)}
                </time>
              </small>
            ) : null}
          </div>
        </div>
      ) : (
        <ol
          className="order-status-timeline"
          aria-label="Các bước xử lý đơn hàng"
        >
          {progressSteps.map((label, index) => {
            const complete =
              index === 0 ||
              order.status === "delivered" ||
              index < currentIndex;
            const current = index === currentIndex;
            return (
              <li
                className={`${complete ? "is-complete" : ""}${current ? " is-current" : ""}`}
                aria-current={current ? "step" : undefined}
                key={label}
              >
                <span className="order-status-timeline__marker">
                  {complete ? <Icon name="check" size={14} /> : index + 1}
                </span>
                <span className="order-status-timeline__label">
                  <strong>{label}</strong>
                  {[
                    order.createdAt,
                    order.confirmedAt,
                    order.packingAt,
                    order.shippedAt,
                    order.deliveredAt,
                  ][index] ? (
                    <small>
                      <time
                        dateTime={
                          [
                            order.createdAt,
                            order.confirmedAt,
                            order.packingAt,
                            order.shippedAt,
                            order.deliveredAt,
                          ][index] ?? undefined
                        }
                      >
                        {dateTime(
                          [
                            order.createdAt,
                            order.confirmedAt,
                            order.packingAt,
                            order.shippedAt,
                            order.deliveredAt,
                          ][index]!,
                        )}
                      </time>
                    </small>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function OrderSummaryCard({
  order,
  images,
  summaryRef,
  sticky,
}: {
  order: OrderSummary;
  images: Record<string, string>;
  summaryRef: RefObject<HTMLElement | null>;
  sticky: boolean;
}) {
  const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <section
      className="shopping-card order-panel order-summary-live"
      data-sticky={sticky ? "true" : "false"}
      ref={summaryRef}
      aria-labelledby="order-summary-title"
    >
      <div className="order-summary-live__heading">
        <div>
          <h2 id="order-summary-title">Chi tiết đơn hàng</h2>
          <p>
            {order.items.length} mặt hàng · Tổng số lượng: {quantity}
          </p>
        </div>
        <Icon name="shopping-bag" size={19} />
      </div>
      <ul className="order-items-live">
        {order.items.map((item, index) => {
          const variant = item.variant?.trim();
          return (
            <li
              key={`${item.productId ?? "legacy"}-${item.variantId ?? "item"}-${index}`}
            >
              <OrderItemImage
                src={item.variantId ? images[item.variantId] : undefined}
                alt={item.name}
              />
              <div className="order-item-live__info">
                <strong>{item.name}</strong>
                {item.sku ? <small>SKU: {item.sku}</small> : null}
                {variant && variant.toLocaleLowerCase("vi") !== "mặc định" ? (
                  <small>Phiên bản: {variant}</small>
                ) : null}
                <small>
                  {item.quantity} × {currency.format(item.unitPrice)}
                </small>
              </div>
              <strong className="order-item-live__total">
                {currency.format(item.subtotal)}
              </strong>
            </li>
          );
        })}
      </ul>
      <div className="order-price-breakdown">
        <p>
          <span>Tiền hàng</span>
          <strong>{currency.format(order.subtotal)}</strong>
        </p>
        <p>
          <span>Phí vận chuyển</span>
          <strong>{currency.format(order.shippingFee)}</strong>
        </p>
        {order.discount > 0 || order.couponCode ? (
          <p>
            <span>{order.couponCode ? `Voucher (${order.couponCode})` : "Giảm giá"}</span>
            <strong>−{currency.format(order.discount)}</strong>
          </p>
        ) : null}
        <p className="order-price-breakdown__total">
          <span>Tổng thanh toán</span>
          <strong>{currency.format(order.total)}</strong>
        </p>
      </div>
    </section>
  );
}

function OrderShippingCard({ order }: { order: OrderSummary }) {
  const [copyMessage, setCopyMessage] = useState("");
  return (
    <section
      className="shopping-card order-panel"
      aria-labelledby="order-shipping-title"
    >
      <div className="order-panel__heading">
        <div>
          <p className="eyebrow">GIAO HÀNG</p>
          <h2 id="order-shipping-title">Thông tin nhận hàng</h2>
        </div>
        <Icon name="map-pin" size={19} />
      </div>
      <dl className="order-information-list">
        {order.recipientName ? (
          <div>
            <dt>Người nhận</dt>
            <dd>{order.recipientName}</dd>
          </div>
        ) : null}
        {order.phone ? (
          <div>
            <dt>Số điện thoại</dt>
            <dd>{order.phone}</dd>
          </div>
        ) : null}
        {order.address ? (
          <div>
            <dt>Địa chỉ giao hàng</dt>
            <dd>{formatDeliveryAddress(order.address)}</dd>
          </div>
        ) : null}
        {order.shippingName ? (
          <div>
            <dt>Phương thức</dt>
            <dd>{order.shippingName}</dd>
          </div>
        ) : null}
        {order.estimate ? (
          <div>
            <dt>Thời gian dự kiến</dt>
            <dd>{order.estimate}</dd>
          </div>
        ) : null}
        {order.note ? (
          <div>
            <dt>Ghi chú đơn hàng</dt>
            <dd>{order.note}</dd>
          </div>
        ) : null}
        {order.shipment ? (
          <>
            <div>
              <dt>Đơn vị vận chuyển</dt>
              <dd>{order.shipment.carrier}</dd>
            </div>
            {order.shipment.trackingNumber ? (
              <div>
                <dt>Mã vận đơn</dt>
                <dd>
                  {order.shipment.trackingNumber}{" "}
                  <button
                    type="button"
                    className="shopping-text-button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          order.shipment!.trackingNumber!,
                        );
                        setCopyMessage("Đã sao chép mã vận đơn.");
                      } catch {
                        setCopyMessage(
                          "Vui lòng chọn mã vận đơn và sao chép thủ công.",
                        );
                      }
                    }}
                  >
                    Sao chép mã vận đơn
                  </button>
                </dd>
              </div>
            ) : null}
            {order.shipment.trackingUrl ? (
              <div>
                <dt>Theo dõi vận chuyển</dt>
                <dd>
                  <a
                    href={order.shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở trang vận chuyển ↗
                  </a>
                </dd>
              </div>
            ) : null}
            {order.shipment.estimatedDeliveryAt ? (
              <div>
                <dt>Dự kiến giao</dt>
                <dd>{dateTime(order.shipment.estimatedDeliveryAt)}</dd>
              </div>
            ) : null}
          </>
        ) : null}
      </dl>
      <span role="status" className="visually-hidden">
        {copyMessage}
      </span>
      {order.shippingIsTest ? (
        <p className="order-information-note">
          Phương thức giao hàng đang ở cấu hình thử nghiệm, chưa xác nhận hãng
          vận chuyển.
        </p>
      ) : null}
    </section>
  );
}

function OrderPaymentCard({ order }: { order: OrderSummary }) {
  const methodLabels: Record<string, string> = {
    cod: "Thanh toán khi nhận hàng (COD)",
    bank_transfer: "Chuyển khoản ngân hàng",
    store: "Thanh toán tại cửa hàng",
  };
  const paymentStatus =
    order.paymentStatus === "paid"
      ? "Đã thanh toán"
      : order.paymentStatus === "failed"
        ? "Thanh toán thất bại"
        : order.paymentMethod === "cod"
          ? "Chưa thanh toán"
          : "Chờ xác nhận thanh toán";
  const instruction =
    order.paymentStatus === "paid"
      ? "Thanh toán đã được xác nhận."
      : order.paymentStatus === "failed"
        ? "Thanh toán chưa hoàn tất. Vui lòng liên hệ cửa hàng để được hỗ trợ."
        : order.paymentMethod === "cod"
          ? "Khoản thanh toán sẽ được thu khi đơn hàng được giao."
          : order.paymentMethod === "bank_transfer" &&
              order.paymentStatus === "pending"
            ? "Thông tin chuyển khoản đã xác minh hiện chưa được cấu hình trên trang này. Vui lòng liên hệ cửa hàng để xác nhận trước khi chuyển khoản."
            : order.paymentMethod === "bank_transfer"
              ? "Cửa hàng chưa ghi nhận khoản chuyển khoản. Vui lòng liên hệ để được xác minh."
              : "Vui lòng thanh toán theo phương thức đã chọn.";
  return (
    <section
      className="shopping-card order-panel"
      aria-labelledby="order-payment-title"
    >
      <div className="order-panel__heading">
        <div>
          <p className="eyebrow">THANH TOÁN</p>
          <h2 id="order-payment-title">Thông tin thanh toán</h2>
        </div>
        <Icon name="credit-card" size={19} />
      </div>
      <dl className="order-information-list order-payment-list">
        <div>
          <dt>Phương thức thanh toán</dt>
          <dd>{methodLabels[order.paymentMethod] ?? "Phương thức đã chọn"}</dd>
        </div>
        <div>
          <dt>Trạng thái thanh toán</dt>
          <dd>{paymentStatus}</dd>
        </div>
        {order.paymentStatus === "paid" ? (
          <div>
            <dt>Số tiền đã thanh toán</dt>
            <dd>{currency.format(order.total)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="order-information-note">{instruction}</p>
    </section>
  );
}

function OrderPageHeader({
  order,
  createdHere,
  payment,
}: {
  order: OrderSummary;
  createdHere: boolean;
  payment: boolean;
}) {
  const cancelled = order.status === "cancelled";
  const confirmation = createdHere && !cancelled;
  const title = cancelled
    ? "Đơn hàng đã hủy"
    : confirmation
      ? "Đặt hàng thành công!"
      : payment
        ? "Thông tin thanh toán"
        : "Chi tiết đơn hàng";
  return (
    <header
      className={`order-page-header${confirmation ? " order-page-header--confirmation" : ""}`}
    >
      {confirmation ? (
        <span className="order-success-icon" aria-hidden="true">
          <Icon name="check" size={25} />
        </span>
      ) : null}
      <div className="order-page-header__content">
        <p className="eyebrow">ĐƠN HÀNG</p>
        <h1>{title}</h1>
        <p className="order-page-header__description">
          {confirmation
            ? order.status === "new"
              ? "Cảm ơn bạn đã mua sắm tại VOLT Store. Đơn hàng của bạn đã được ghi nhận và đang chờ xác nhận."
              : "Cảm ơn bạn đã mua sắm tại VOLT Store. Đơn hàng của bạn đã được ghi nhận."
            : cancelled
              ? "Đơn hàng này đã hủy và sẽ không tiếp tục được xử lý."
              : "Theo dõi trạng thái và thông tin của đơn hàng."}
        </p>
        <OrderReference code={order.code} />
        <p className="order-page-header__date">
          Ngày đặt{" "}
          <time dateTime={order.createdAt}>{dateTime(order.createdAt)}</time>
        </p>
        {confirmation ? (
          <div className="order-page-header__actions">
            <Link href="/products" className="button button--primary">
              Tiếp tục mua sắm
            </Link>
            <Link
              href={`/orders/${encodeURIComponent(order.code)}`}
              className="button shopping-outline"
            >
              Theo dõi đơn hàng
            </Link>
          </div>
        ) : null}
      </div>
    </header>
  );
}

function OrderLoading() {
  return (
    <div className="order-loading" role="status" aria-label="Đang tải đơn hàng">
      <span />
      <span />
      <span />
      <p>Đang tải chi tiết đơn hàng…</p>
    </div>
  );
}

function LiveOrder({
  id,
  payment = false,
  confirmation = false,
  backToOrders = false,
}: {
  id?: string;
  payment?: boolean;
  confirmation?: boolean;
  backToOrders?: boolean;
}) {
  const { orderProofs, saveAccessProof } = useStorefront();
  const storedProof = id ? (orderProofs[id] ?? "") : "";
  const [code, setCode] = useState(id ?? "");
  const [proof, setProof] = useState("");
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [problem, setProblem] = useState("");
  const [cancelProblem, setCancelProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [contextChecked, setContextChecked] = useState(!confirmation);
  const [createdHere, setCreatedHere] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [imageState, setImageState] = useState<{
    key: string;
    images: Record<string, string>;
  }>({ key: "", images: {} });
  const [stickySummary, setStickySummary] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const cancellationLock = useRef(false);

  useEffect(() => {
    if (!confirmation || !id) return;
    let active = true;
    const timer = window.setTimeout(() => {
      let isNewOrder = false;
      try {
        const marker = sessionStorage.getItem("machmo.created-order.v1");
        isNewOrder = marker?.toUpperCase() === id.toUpperCase();
        if (marker) sessionStorage.removeItem("machmo.created-order.v1");
      } catch {
        // A missing UI marker does not affect access to the persisted order.
      }
      if (active) {
        setCreatedHere(isNewOrder);
        setContextChecked(true);
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [confirmation, id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    lookupOrder(id, storedProof)
      .then((data) => {
        if (active) setOrder(data.order);
      })
      .catch((error) => {
        if (active)
          setProblem(
            error instanceof Error ? error.message : "Không thể tải đơn hàng.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, storedProof]);

  const variantKey = [
    ...new Set(
      (order?.items ?? [])
        .map((item) => item.variantId)
        .filter((value): value is string =>
          Boolean(value && /^[-a-f0-9]{36}$/i.test(value)),
        ),
    ),
  ].join(",");
  useEffect(() => {
    if (!variantKey) return;
    let active = true;
    void fetch("/api/cart/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: variantKey.split(",") }),
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as {
          products?: { variantId?: string; id: string; image?: string }[];
        };
        if (!active) return;
        setImageState({
          key: variantKey,
          images: Object.fromEntries(
            (data.products ?? [])
              .filter((product) => product.image)
              .map((product) => [
                product.variantId ?? product.id,
                product.image!,
              ]),
          ),
        });
      })
      .catch(() => {
        // Catalog images are an optional visual fallback; order snapshots remain complete.
      });
    return () => {
      active = false;
    };
  }, [variantKey]);
  const productImages = imageState.key === variantKey ? imageState.images : {};

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (cancelDialogOpen && !dialog.open) dialog.showModal();
    if (!cancelDialogOpen && dialog.open) dialog.close();
  }, [cancelDialogOpen]);

  useEffect(() => {
    if (!order) return;
    const summary = summaryRef.current;
    if (!summary) return;
    const updateSticky = () => {
      const headerHeight =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            "--site-header-height",
          ),
        ) || 0;
      const offset = headerHeight + 24;
      const next =
        window.innerWidth > 1023 &&
        summary.getBoundingClientRect().height <=
          window.innerHeight - offset - 24;
      setStickySummary((current) => (current === next ? current : next));
    };
    updateSticky();
    const observer = new ResizeObserver(updateSticky);
    observer.observe(summary);
    window.addEventListener("resize", updateSticky);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSticky);
    };
  }, [order]);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setProblem("");
    setNotice("");
    try {
      const data = await lookupOrder(code.trim().toUpperCase(), proof.trim());
      setOrder(data.order);
      if (proof.trim()) saveAccessProof(data.order.code, proof.trim());
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Không thể tra cứu đơn hàng.",
      );
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }

  async function submitCancellation() {
    if (!order || cancellationLock.current) return;
    cancellationLock.current = true;
    setCancelling(true);
    setCancelProblem("");
    setProblem("");
    try {
      const data = await cancelOrder(
        order.code,
        proof.trim() || orderProofs[order.code] || "",
      );
      setOrder(data.order);
      setCancelDialogOpen(false);
      setNotice("Đơn hàng đã được hủy.");
    } catch (error) {
      setCancelProblem(
        error instanceof Error ? error.message : "Không thể hủy đơn hàng.",
      );
    } finally {
      cancellationLock.current = false;
      setCancelling(false);
    }
  }

  const showDetails = Boolean(order && contextChecked && !loading);
  const currentOrder = order;
  return (
    <main className="shopping-page order-page container" id="main-content">
      {backToOrders ? (
        <Link href="/account/orders" className="text-link order-back-link">
          <span aria-hidden="true">←</span> Đơn hàng của tôi
        </Link>
      ) : null}
      {currentOrder && showDetails ? (
        <>
          <OrderPageHeader
            order={currentOrder}
            createdHere={createdHere}
            payment={payment}
          />
          {problem ? (
            <p className="shopping-warning" role="alert">
              {problem}
            </p>
          ) : null}
          {notice ? (
            <p className="order-cancel-notice" role="status">
              {notice}
            </p>
          ) : null}
          {orderProofs[currentOrder.code] ? (
            <div className="shopping-warning order-proof-notice">
              <p>
                Lưu mã bảo mật này để tra cứu trên thiết bị khác. Mã chỉ được
                hiển thị trong phiên đặt hàng hiện tại.
              </p>
              <code>{orderProofs[currentOrder.code]}</code>
            </div>
          ) : null}
          {payment && currentOrder.paymentMethod === "bank_transfer" ? (
            <BankTransferPayment
              key={currentOrder.code}
              order={currentOrder}
              proof={proof.trim() || orderProofs[currentOrder.code] || ""}
              full
              onUpdate={setOrder}
            />
          ) : null}
          <div className="order-details-grid">
            <OrderStatusTimeline order={currentOrder} />
            <OrderSummaryCard
              order={currentOrder}
              images={productImages}
              summaryRef={summaryRef}
              sticky={stickySummary}
            />
            <OrderShippingCard order={currentOrder} />
            {currentOrder.paymentMethod === "bank_transfer" ? (
              payment ? null : (
                <BankTransferPayment
                  key={currentOrder.code}
                  order={currentOrder}
                  proof={proof.trim() || orderProofs[currentOrder.code] || ""}
                  onUpdate={setOrder}
                />
              )
            ) : (
              <OrderPaymentCard order={currentOrder} />
            )}
            <section
              className="shopping-card order-panel order-support-panel"
              aria-labelledby="order-support-title"
            >
              <div>
                <p className="eyebrow">HỖ TRỢ</p>
                <h2 id="order-support-title">Cần hỗ trợ đơn hàng?</h2>
                <p>
                  Vui lòng cung cấp mã đơn hàng khi liên hệ để được hỗ trợ nhanh
                  hơn.
                </p>
                <a className="text-link" href="mailto:dienpromax@no1.ultra">
                  Liên hệ qua email
                </a>
              </div>
              {currentOrder.canCancel ? (
                <button
                  className="button order-cancel-button"
                  type="button"
                  onClick={() => {
                    setCancelProblem("");
                    setCancelDialogOpen(true);
                  }}
                >
                  Hủy đơn hàng
                </button>
              ) : null}
              <Link className="text-link" href="/products">
                Tiếp tục mua sắm
              </Link>
            </section>
          </div>
          <dialog
            className="order-cancel-dialog"
            ref={dialogRef}
            aria-labelledby="order-cancel-title"
            aria-describedby="order-cancel-description"
            onCancel={(event) => {
              if (cancelling) {
                event.preventDefault();
                return;
              }
              setCancelDialogOpen(false);
            }}
            onClose={() => setCancelDialogOpen(false)}
          >
            <span className="order-cancel-dialog__icon" aria-hidden="true">
              <Icon name="close" size={19} />
            </span>
            <h2 id="order-cancel-title">Bạn có chắc muốn hủy đơn hàng?</h2>
            <p id="order-cancel-description">
              Đơn hàng sẽ không tiếp tục được xử lý sau khi hủy. Nếu đã chuyển
              khoản, vui lòng liên hệ shop để kiểm tra khoản tiền trước khi hủy.
            </p>
            {cancelProblem ? (
              <p className="field-error" role="alert">
                {cancelProblem}
              </p>
            ) : null}
            <div className="order-cancel-dialog__actions">
              <button
                className="button shopping-outline"
                type="button"
                disabled={cancelling}
                autoFocus
                onClick={() => setCancelDialogOpen(false)}
              >
                Giữ đơn hàng
              </button>
              <button
                className="button order-cancel-button"
                type="button"
                disabled={cancelling}
                onClick={() => void submitCancellation()}
              >
                {cancelling ? "Đang hủy đơn hàng…" : "Xác nhận hủy"}
              </button>
            </div>
          </dialog>
        </>
      ) : loading || !contextChecked ? (
        <OrderLoading />
      ) : (
        <>
          <div className="shopping-page-heading order-lookup-heading">
            <div>
              <p className="eyebrow">ĐƠN HÀNG</p>
              <h1>
                {payment
                  ? "Thông tin thanh toán"
                  : id
                    ? "Chi tiết đơn hàng"
                    : "Tra cứu đơn hàng"}
              </h1>
            </div>
            <Link href="/products" className="text-link">
              Tiếp tục mua sắm
            </Link>
          </div>
          {problem ? (
            <p className="shopping-warning" role="alert">
              {problem}
            </p>
          ) : null}
          <form
            className="shopping-card checkout-fields order-lookup-form"
            onSubmit={(event) => void load(event)}
          >
            <label>
              Mã đơn hàng
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
                maxLength={35}
                autoComplete="off"
              />
            </label>
            <label>
              Mã bảo mật (cần khi dùng thiết bị khác)
              <input
                value={proof}
                onChange={(event) => setProof(event.target.value)}
                type="password"
                maxLength={43}
                autoComplete="off"
              />
            </label>
            <button className="button button--primary" disabled={loading}>
              Tra cứu an toàn
            </button>
            <p className="shopping-muted">
              Đơn hàng chỉ được mở bằng phiên đặt hàng hiện tại, tài khoản chủ
              đơn hoặc mã bảo mật đã cấp.
            </p>
          </form>
        </>
      )}
    </main>
  );
}

export function OrderConfirmation({ id }: { id: string }) {
  const { fixture } = useStorefront();
  return fixture ? (
    <DemoConfirmation id={id} />
  ) : (
    <LiveOrder id={id} confirmation />
  );
}

export function PaymentPage({ id }: { id: string }) {
  const { fixture } = useStorefront();
  return fixture ? <DemoPayment id={id} /> : <LiveOrder id={id} payment />;
}

export function TrackOrderPage({
  id,
  backToOrders = false,
}: {
  id?: string;
  backToOrders?: boolean;
}) {
  const { fixture } = useStorefront();
  return fixture ? (
    <DemoTracking id={id} />
  ) : (
    <LiveOrder id={id} backToOrders={backToOrders} />
  );
}
