import Link from "next/link";
import { currency } from "@/lib/format";
import { omsDate } from "@/lib/admin/orders/model";
import {
  aggregatePicking,
  type DocumentOrder,
} from "@/lib/admin/orders/operations";
import { PrintButton } from "./print-button";

export function OrderDocuments({
  orders,
  kind,
  canPrint = true,
}: {
  orders: DocumentOrder[];
  kind: "order" | "packing" | "picking";
  canPrint?: boolean;
}) {
  const picking = kind === "picking";
  const rows = picking ? aggregatePicking(orders) : [];
  const pickingHasSku = rows.some((row) => row.sku);
  return (
    <div className="oms-documents">
      <div className="oms-no-print oms-document-toolbar">
        <Link prefetch={false} href="/admin/orders" className="oms-back">
          ← Danh sách đơn hàng
        </Link>
        {canPrint ? <PrintButton /> : null}
      </div>
      {picking ? (
        <article className="oms-document">
          <header>
            <strong>VOLT Store</strong>
            <h1>Phiếu lấy hàng</h1>
          </header>
          <p>
            {orders.length} đơn hàng · {rows.length} mã sản phẩm ·{" "}
            {rows.reduce((n, r) => n + r.quantity, 0)} sản phẩm
          </p>
          <p className="oms-wrap">
            Đơn hàng: {orders.map((o) => o.code).join(", ")}
          </p>
          <p className="oms-no-print oms-muted">
            Phiếu chuẩn bị lấy hàng. Hãy kiểm đếm riêng cho từng đơn khi đóng
            gói.
          </p>
          <table>
            <thead>
              <tr>
                {pickingHasSku ? <th scope="col">SKU</th> : null}
                <th scope="col">Sản phẩm / biến thể</th>
                <th scope="col">Số lượng</th>
                <th scope="col">Phân bổ theo đơn</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  {pickingHasSku ? <td>{r.sku ?? "—"}</td> : null}
                  <td>
                    {r.name}
                    {r.variant ? <small>{r.variant}</small> : null}
                  </td>
                  <td>{r.quantity}</td>
                  <td>
                    <details open>
                      <summary>{r.allocations.length} đơn hàng</summary>
                      <div>
                        {r.allocations.map((a) => (
                          <p key={a.code}>
                            {a.code}: <strong>{a.quantity}</strong>
                          </p>
                        ))}
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      ) : (
        orders.map((order) => {
          const hasSku = order.items.some((item) => item.sku);
          return (
            <article className="oms-document" key={order.id}>
              <header>
                <strong>VOLT Store</strong>
                <h1>
                  {kind === "packing" ? "Phiếu đóng gói" : "Phiếu đơn hàng"}
                </h1>
              </header>
              <p>
                <strong>{order.code}</strong>
                <br />
                Ngày đặt: {omsDate.format(new Date(order.createdAt))}
              </p>
              <p>
                Người nhận: {order.name}
                <br />
                Điện thoại: {order.phone}
                <br />
                Địa chỉ: {order.address}
                <br />
                Phương thức giao hàng: {order.shippingName ?? "Chưa ghi nhận"}
              </p>
              <table>
                <thead>
                  <tr>
                    {kind === "packing" ? <th scope="col">Kiểm</th> : null}
                    <th scope="col">Sản phẩm</th>
                    {hasSku ? <th scope="col">SKU</th> : null}
                    <th scope="col">Biến thể</th>
                    <th scope="col">SL</th>
                    {kind === "order" ? (
                      <>
                        <th scope="col">Đơn giá</th>
                        <th scope="col">Thành tiền</th>
                      </>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      {kind === "packing" ? <td>□</td> : null}
                      <td>{i.name}</td>
                      {hasSku ? <td>{i.sku ?? "—"}</td> : null}
                      <td>{i.variant ?? "—"}</td>
                      <td>{i.quantity}</td>
                      {kind === "order" ? (
                        <>
                          <td>{currency.format(i.price ?? 0)}</td>
                          <td>
                            {currency.format((i.price ?? 0) * i.quantity)}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
              {order.note ? (
                <p className="oms-plain-text">
                  Ghi chú của khách hàng: {order.note}
                </p>
              ) : null}
              {kind === "order" ? (
                <dl>
                  <div>
                    <dt>Tạm tính</dt>
                    <dd>{currency.format(order.subtotal ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Phí vận chuyển</dt>
                    <dd>{currency.format(order.shippingFee ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Giảm giá</dt>
                    <dd>{currency.format(order.discount ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Tổng đơn hàng</dt>
                    <dd>
                      <strong>{currency.format(order.total ?? 0)}</strong>
                    </dd>
                  </div>
                </dl>
              ) : null}
            </article>
          );
        })
      )}
    </div>
  );
}
