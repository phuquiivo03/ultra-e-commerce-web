"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useStorefront } from "@/components/storefront-interactions";
import { currency } from "@/lib/format";
import {
  lookupOrder,
  cancelOrder,
  type OrderSummary,
} from "@/lib/checkout-client";
import { CopyButton } from "@/components/product-detail/copy-button";
const DemoConfirmation = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.OrderConfirmation),
);
const DemoPayment = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.PaymentPage),
);
const DemoTracking = dynamic(() =>
  import("./fixture-order-pages").then((m) => m.TrackOrderPage),
);
const statuses: Record<string, string> = {
  new: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao hàng",
  delivered: "Đã giao hàng",
  cancelled: "Đã hủy",
};
function LiveOrder({
  id,
  payment = false,
}: {
  id?: string;
  payment?: boolean;
}) {
  const { orderProofs } = useStorefront();
  const [code, setCode] = useState(id ?? "");
  const [proof, setProof] = useState("");
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  useEffect(() => {
    if (!id) return;
    let active = true;
    lookupOrder(id)
      .then((data) => {
        if (active) setOrder(data.order);
      })
      .catch((error) => {
        if (active) setProblem(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function load() {
    setLoading(true);
    setProblem("");
    try {
      const data = await lookupOrder(code.trim().toUpperCase(), proof.trim());
      setOrder(data.order);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Không thể tra cứu.");
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="shopping-page container" id="main-content">
      <div className="shopping-page-heading">
        <div>
          <p className="eyebrow">ĐƠN HÀNG</p>
          <h1>
            {payment
              ? "Thông tin thanh toán"
              : id
                ? "Đơn hàng của bạn"
                : "Tra cứu đơn hàng"}
          </h1>
        </div>
        <Link href="/products" className="text-link">
          Tiếp tục mua sắm
        </Link>
      </div>
      {!id || !order ? (
        <form
          className="shopping-card checkout-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void load();
          }}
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
            Dùng phiên đặt hàng hiện tại hoặc mã bảo mật đã lưu. Số điện thoại
            không dùng làm mật khẩu.
          </p>
        </form>
      ) : null}
      {loading ? <p role="status">Đang kiểm tra đơn hàng…</p> : null}
      {problem ? (
        <p className="shopping-warning" role="alert">
          {problem}
        </p>
      ) : null}
      {order ? (
        <div className="shopping-layout">
          <section className="shopping-card">
            <h2>
              {order.code}{" "}
              <CopyButton text={order.code} label="Chép mã đơn hàng" />
            </h2>
            <dl className="order-facts">
              <div>
                <dt>Trạng thái đơn</dt>
                <dd>{statuses[order.status] ?? order.status}</dd>
              </div>
              <div>
                <dt>Thanh toán</dt>
                <dd>
                  {order.paymentStatus === "paid"
                    ? "Đã xác nhận thanh toán"
                    : order.paymentMethod === "cod"
                      ? "Chưa thanh toán · COD"
                      : "Chờ xác nhận chuyển khoản"}
                </dd>
              </div>
              <div>
                <dt>Giao hàng</dt>
                <dd>
                  {order.shippingName} · {order.estimate}
                </dd>
              </div>
            </dl>
            {payment &&
            order.paymentMethod === "bank_transfer" &&
            order.paymentStatus !== "paid" ? (
              <p className="shopping-warning">
                Đơn đang chờ xác nhận. Liên hệ cửa hàng để nhận thông tin chuyển
                khoản đã xác minh. Chưa tích hợp cổng thanh toán hoặc tự động
                xác nhận.
              </p>
            ) : null}
            {orderProofs[order.code] ? (
              <div className="shopping-warning">
                <p>
                  Lưu mã bảo mật này để tra cứu trên thiết bị khác. Mã không
                  được lưu trong bộ nhớ trình duyệt.
                </p>
                <code>{orderProofs[order.code]}</code>{" "}
                <CopyButton
                  text={orderProofs[order.code]}
                  label="Chép mã bảo mật"
                />
              </div>
            ) : null}
            {["new", "confirmed"].includes(order.status) &&
            order.paymentStatus !== "paid" ? (
              <button
                type="button"
                className="button"
                onClick={async () => {
                  setProblem("");
                  try {
                    const data = await cancelOrder(order.code, proof.trim());
                    setOrder(data.order);
                  } catch (error) {
                    setProblem(
                      error instanceof Error
                        ? error.message
                        : "Không thể hủy đơn.",
                    );
                  }
                }}
              >
                Hủy đơn hàng
              </button>
            ) : null}
          </section>
          <section className="shopping-card order-summary">
            <h2>Chi tiết đơn hàng</h2>
            <ul className="order-items">
              {order.items.map((item) => (
                <li key={item.variantId}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      SKU: {item.sku} · {item.variant}
                    </small>
                    <small>
                      {item.quantity} × {currency.format(item.unitPrice)}
                    </small>
                  </div>
                  <strong>{currency.format(item.subtotal)}</strong>
                </li>
              ))}
            </ul>
            <p className="shopping-total-row">
              Tiền hàng <strong>{currency.format(order.subtotal)}</strong>
            </p>
            <p className="shopping-total-row">
              Vận chuyển <strong>{currency.format(order.shippingFee)}</strong>
            </p>
            <p className="shopping-total-row shopping-grand-total">
              Tổng đơn hàng <strong>{currency.format(order.total)}</strong>
            </p>
          </section>
        </div>
      ) : null}
    </main>
  );
}
export function OrderConfirmation({ id }: { id: string }) {
  const { fixture } = useStorefront();
  return fixture ? <DemoConfirmation id={id} /> : <LiveOrder id={id} />;
}
export function PaymentPage({ id }: { id: string }) {
  const { fixture } = useStorefront();
  return fixture ? <DemoPayment id={id} /> : <LiveOrder id={id} payment />;
}
export function TrackOrderPage({ id }: { id?: string }) {
  const { fixture } = useStorefront();
  return fixture ? <DemoTracking id={id} /> : <LiveOrder id={id} />;
}
