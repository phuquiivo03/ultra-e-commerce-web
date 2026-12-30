import Link from "next/link";
import type { Permission } from "@/lib/auth/permissions";
import type { OrderDetail } from "@/lib/admin/orders/model";
import { currency } from "@/lib/format";
import { orderStatusLabels } from "@/lib/orders";
import { methodLabels, omsDate } from "@/lib/admin/orders/model";
import { CopyReference, StatusBadge } from "./shared";
import { OrderActions } from "./order-actions";
import { OrderActivityHistory, OrderNotes } from "./order-history";
import { OrderRefresh } from "./refresh";
import { OrderItemImage } from "@/components/shopping/order-item-image";
import type { OrderOperations } from "@/lib/admin/orders/operations";
import { PackingChecklist } from "./packing-checklist";
import { ShipmentInformation } from "./shipment";
import { OrderEmailHistory } from "./email-history";
const date = (value: string | null) =>
  value
    ? omsDate.format(new Date(value))
    : "Chưa có mốc thời gian được ghi nhận";
export function OrderDetailView({
  order,
  capabilities,
  backQuery,
  operations,
}: {
  order: OrderDetail;
  capabilities: Partial<Record<Permission, boolean>>;
  backQuery: string;
  operations?: OrderOperations;
}) {
  const milestones = [
    { status: "new", label: "Đã đặt hàng", at: order.created_at },
    { status: "confirmed", label: "Đã xác nhận", at: order.confirmed_at },
    { status: "packing", label: "Đang đóng gói", at: order.packing_at },
    { status: "shipping", label: "Đang giao", at: order.shipped_at },
    { status: "delivered", label: "Đã giao", at: order.delivered_at },
  ];
  const current = milestones.findIndex((m) => m.status === order.status);
  return (
    <>
      <Link
        prefetch={false}
        className="oms-back"
        href={`/admin/orders?${backQuery}`}
      >
        ← Quay lại danh sách đơn hàng
      </Link>
      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">CHI TIẾT ĐƠN HÀNG</span>
          <h1 className="oms-order-title">
            <span>{order.lookup_code}</span>
            <CopyReference code={order.lookup_code} />
          </h1>
          <p>Đặt lúc {date(order.created_at)}</p>
          <div className="oms-badges">
            <StatusBadge value={order.status} />
            <StatusBadge value={order.payment_status} payment />
          </div>
        </div>
        <OrderRefresh />
      </div>
      <div className="admin-card oms-panel oms-primary-actions">
        <OrderActions
          order={{ ...order, packed_at: operations?.packed_at }}
          capabilities={capabilities}
        />
        <div className="oms-document-toolbar">
          {capabilities["orders.print"] ? (
            <>
              <Link
                prefetch={false}
                href={`/admin/orders/${order.id}/print`}
                className="oms-text-button"
              >
                In phiếu đơn hàng
              </Link>
              <Link
                prefetch={false}
                href={`/admin/orders/${order.id}/packing-slip`}
                className="oms-text-button"
              >
                In phiếu đóng gói
              </Link>
            </>
          ) : null}
          {capabilities["orders.picking.read"] &&
          ["confirmed", "packing"].includes(order.status) ? (
            <Link
              prefetch={false}
              href={`/admin/orders/picking-list?ids=${order.id}`}
              className="oms-text-button"
            >
              Tạo phiếu lấy hàng
            </Link>
          ) : null}
        </div>
      </div>
      <div className="oms-detail-layout">
        <div className="oms-main-column">
          {operations && operations.checks.length ? (
            <PackingChecklist
              key={order.id}
              order={order}
              operations={operations}
              canManage={Boolean(capabilities["orders.packing.manage"])}
              canReopen={Boolean(capabilities["orders.packing.reopen"])}
            />
          ) : null}
          <section className="admin-card oms-panel">
            <h2>Tiến trình đơn hàng</h2>
            {order.status === "cancelled" ? (
              <div className="oms-cancelled">
                <strong>Đơn hàng đã hủy</strong>
                <p className="oms-plain-text">
                  {order.cancellation_reason ?? "Chưa ghi nhận lý do hủy."}
                </p>
                <small>{date(order.cancelled_at)}</small>
              </div>
            ) : (
              <ol className="oms-milestones">
                {milestones.map((m, i) => (
                  <li
                    key={m.status}
                    className={i <= current ? "is-complete" : ""}
                    aria-current={i === current ? "step" : undefined}
                  >
                    <span aria-hidden="true">{i < current ? "✓" : i + 1}</span>
                    <div>
                      <strong>{m.label}</strong>
                      <small>
                        {m.at
                          ? date(m.at)
                          : i <= current
                            ? "Chưa ghi nhận thời gian"
                            : "Chưa thực hiện"}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="admin-card oms-panel">
            <h2>
              Sản phẩm đã mua{" "}
              <span className="oms-muted">({order.items.length} mặt hàng)</span>
            </h2>
            <ul className="oms-items">
              {order.items.map((item) => (
                <li key={item.id}>
                  <div className="oms-item-image">
                    <OrderItemImage
                      src={item.image ?? undefined}
                      alt={item.product_name}
                    />
                  </div>
                  <div className="oms-item-copy">
                    <strong>{item.product_name}</strong>
                    {item.variant_name &&
                    !["default", "mặc định", "cấu hình mặc định"].includes(
                      item.variant_name
                        .trim()
                        .normalize("NFC")
                        .toLocaleLowerCase("vi"),
                    ) ? (
                      <span>{item.variant_name}</span>
                    ) : null}
                    {item.sku_snapshot ? <small>SKU: {item.sku_snapshot}</small> : null}
                    <span>
                      {currency.format(item.price)} × {item.quantity}
                    </span>
                  </div>
                  <strong className="oms-item-total">
                    {currency.format(item.price * item.quantity)}
                  </strong>
                </li>
              ))}
            </ul>
            <dl className="oms-price-summary">
              <div>
                <dt>Tạm tính</dt>
                <dd>{currency.format(order.subtotal)}</dd>
              </div>
              <div>
                <dt>Phí vận chuyển</dt>
                <dd>{currency.format(order.shipping_fee)}</dd>
              </div>
              {order.discount > 0 || order.coupon_code ? (
                <div>
                  <dt>{order.coupon_code ? `Voucher (${order.coupon_code})` : "Giảm giá"}</dt>
                  <dd>−{currency.format(order.discount)}</dd>
                </div>
              ) : null}
              <div className="oms-grand-total">
                <dt>Tổng đơn hàng</dt>
                <dd>{currency.format(order.total)}</dd>
              </div>
            </dl>
          </section>
          {capabilities["orders.notes.read"] ||
          capabilities["orders.notes.manage"] ? (
            <OrderNotes
              key={`${order.id}-${order.version}`}
              id={order.id}
              version={order.version}
              history={order.notes}
              canAdd={Boolean(capabilities["orders.notes.manage"])}
            />
          ) : null}
          {order.activity ? (
            <OrderActivityHistory id={order.id} history={order.activity} />
          ) : null}
        </div>
        <aside className="oms-side-column">
          {operations?.shipment ? (
            <ShipmentInformation
              key={order.version}
              order={order}
              shipment={operations.shipment}
              canManage={Boolean(capabilities["orders.shipments.manage"])}
            />
          ) : null}
          {operations?.emails ? (
            <OrderEmailHistory
              key={`email-${order.version}`}
              id={order.id}
              version={order.version}
              status={order.status}
              history={operations.emails}
              canRetry={Boolean(capabilities["orders.email.retry"])}
              canResend={Boolean(capabilities["orders.email.resend"])}
            />
          ) : null}
          <section className="admin-card oms-panel">
            <h2>Thông tin khách hàng</h2>
            <dl className="oms-definition">
              <div>
                <dt>Họ và tên</dt>
                <dd>{order.customer_name}</dd>
              </div>
              <div>
                <dt>Điện thoại</dt>
                <dd>
                  <a href={`tel:${order.phone}`}>{order.phone}</a>
                </dd>
              </div>
              {order.email ? (
                <div>
                  <dt>Email</dt>
                  <dd>{order.email}</dd>
                </div>
              ) : null}
              <div>
                <dt>Loại khách hàng</dt>
                <dd>
                  {order.is_guest ? "Khách vãng lai" : "Khách đã đăng ký"}
                </dd>
              </div>
            </dl>
          </section>
          <section className="admin-card oms-panel">
            <h2>Thông tin giao hàng</h2>
            <dl className="oms-definition">
              <div>
                <dt>Người nhận</dt>
                <dd>{order.customer_name}</dd>
              </div>
              <div>
                <dt>Điện thoại</dt>
                <dd>{order.phone}</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd className="oms-plain-text">{order.address}</dd>
              </div>
              <div>
                <dt>Phương thức</dt>
                <dd>{order.shipping_name ?? "Chưa có thông tin"}</dd>
              </div>
              <div>
                <dt>Phí vận chuyển</dt>
                <dd>{currency.format(order.shipping_fee)}</dd>
              </div>
              {order.shipping_estimate ? (
                <div>
                  <dt>Dự kiến theo cấu hình vận chuyển</dt>
                  <dd>{order.shipping_estimate}</dd>
                </div>
              ) : null}
              {order.note ? (
                <div>
                  <dt>Ghi chú của khách hàng</dt>
                  <dd className="oms-plain-text">{order.note}</dd>
                </div>
              ) : null}
            </dl>
            {order.shipping_is_test ? (
              <p className="oms-notice">
                Phương thức vận chuyển đang ở cấu hình thử nghiệm.
              </p>
            ) : null}
          </section>
          <section className="admin-card oms-panel">
            <h2>Thông tin thanh toán</h2>
            <dl className="oms-definition">
              <div>
                <dt>Phương thức</dt>
                <dd>
                  {methodLabels[order.payment_method] ??
                    "Phương thức chưa xác định"}
                </dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <StatusBadge value={order.payment_status} payment />
                </dd>
              </div>
              <div>
                <dt>Số tiền cần thanh toán</dt>
                <dd>{currency.format(order.total)}</dd>
              </div>
              {order.payment_reference ? (
                <div>
                  <dt>Nội dung chuyển khoản</dt>
                  <dd>{order.payment_reference}</dd>
                </div>
              ) : null}
              {order.payment_bank_snapshot ? (
                <div>
                  <dt>Tài khoản nhận</dt>
                  <dd>
                    {order.payment_bank_snapshot.bankName} ·{" "}
                    {order.payment_bank_snapshot.accountNumber} ·{" "}
                    {order.payment_bank_snapshot.accountName}
                  </dd>
                </div>
              ) : null}
              {order.payment_reported_at ? (
                <div>
                  <dt>Khách đã báo chuyển khoản</dt>
                  <dd>{date(order.payment_reported_at)}</dd>
                </div>
              ) : null}
              {order.payment ? (
                <>
                  <div>
                    <dt>Số tiền đã xác nhận</dt>
                    <dd>{currency.format(order.payment.amount)}</dd>
                  </div>
                  <div>
                    <dt>Thời gian xác nhận</dt>
                    <dd>{date(order.payment.confirmed_at)}</dd>
                  </div>
                  <div>
                    <dt>Người xác nhận</dt>
                    <dd>{order.payment.actor_name_snapshot}</dd>
                  </div>
                  {order.payment.transaction_reference ? (
                    <div>
                      <dt>Mã giao dịch</dt>
                      <dd>{order.payment.transaction_reference}</dd>
                    </div>
                  ) : null}
                  {order.payment.verification_note ? (
                    <div>
                      <dt>Ghi chú xác minh nội bộ</dt>
                      <dd className="oms-plain-text">
                        {order.payment.verification_note}
                      </dd>
                    </div>
                  ) : null}
                </>
              ) : order.payment_status === "paid" ? (
                <div>
                  <dt>Chứng từ xác nhận</dt>
                  <dd>
                    Đơn lịch sử đã thanh toán; chưa có bản ghi xác nhận trong hệ
                    thống mới.
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
          <section className="admin-card oms-panel">
            <h2>Thông tin xử lý</h2>
            <dl className="oms-definition">
              <div>
                <dt>Trạng thái hiện tại</dt>
                <dd>{orderStatusLabels[order.status]}</dd>
              </div>
              <div>
                <dt>Cập nhật gần nhất</dt>
                <dd>{date(order.updated_at)}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </>
  );
}
