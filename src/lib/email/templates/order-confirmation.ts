import { currency } from "@/lib/format";
import type { EmailContent } from "../types";

export type OrderConfirmationData = {
  code: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  items: {
    name: string;
    variant: string | null;
    sku: string | null;
    quantity: number;
    unitPrice: number;
  }[];
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

const orderDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function orderConfirmationEmail(
  order: OrderConfirmationData,
): EmailContent {
  const subject = `Mạch Mở — Xác nhận đơn hàng ${order.code}`;
  const createdAt = orderDate.format(new Date(order.createdAt));
  const payment =
    order.paymentMethod === "cod"
      ? "Thanh toán khi nhận hàng (COD)."
      : "Chuyển khoản ngân hàng. Đơn hàng sẽ được xử lý sau khi xác nhận thanh toán.";
  const totals = [
    ["Tạm tính", currency.format(order.subtotal)],
    ["Phí vận chuyển", currency.format(order.shippingFee)],
    ["Giảm giá", currency.format(order.discount)],
    ["Tổng cộng", currency.format(order.total)],
  ];
  const text = [
    `Xin chào ${order.customerName},`,
    "Mạch Mở đã nhận được đơn hàng của bạn. Cảm ơn bạn đã mua sắm!",
    `Mã đơn hàng: ${order.code}`,
    `Ngày đặt hàng: ${createdAt}`,
    "",
    "Sản phẩm:",
    ...order.items.map((item) =>
      [
        item.name,
        item.variant,
        item.sku ? `SKU: ${item.sku}` : null,
        `${item.quantity} × ${currency.format(item.unitPrice)} = ${currency.format(item.unitPrice * item.quantity)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    "",
    ...totals.map(([label, amount]) => `${label}: ${amount}`),
    "",
    `Người nhận: ${order.customerName}`,
    `Số điện thoại: ${order.phone}`,
    `Địa chỉ giao hàng: ${order.address}`,
    `Phương thức thanh toán: ${payment}`,
    "",
    "Vui lòng giữ mã đơn hàng để liên hệ khi cần hỗ trợ.",
    "Mạch Mở",
  ].join("\n");

  const rows = order.items
    .map(
      (item) => `
    <tr>
      <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb">
        <strong>${escapeHtml(item.name)}</strong>
        ${item.variant ? `<br><span>${escapeHtml(item.variant)}</span>` : ""}
        ${item.sku ? `<br><small>SKU: ${escapeHtml(item.sku)}</small>` : ""}
      </td>
      <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:center">${item.quantity}</td>
      <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${currency.format(item.unitPrice)}</td>
      <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${currency.format(item.unitPrice * item.quantity)}</td>
    </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f4f6;color:#1f2937;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">
  <table role="presentation" style="width:100%;max-width:640px;margin:auto;background:#ffffff;border-radius:12px"><tr><td style="padding:24px">
    <p style="color:#c2410c;font-size:20px;font-weight:bold">MẠCH MỞ</p>
    <h1 style="font-size:24px">Đặt hàng thành công</h1>
    <p>Xin chào ${escapeHtml(order.customerName)},</p>
    <p>Mạch Mở đã nhận được đơn hàng của bạn. Cảm ơn bạn đã mua sắm!</p>
    <p><strong>Mã đơn hàng:</strong> <span style="overflow-wrap:anywhere">${escapeHtml(order.code)}</span><br><strong>Ngày đặt hàng:</strong> ${escapeHtml(createdAt)}</p>
    <h2 style="font-size:18px">Chi tiết đơn hàng</h2>
    <table aria-label="Sản phẩm đã đặt" style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr style="background:#fff7ed"><th scope="col" style="padding:8px;text-align:left">Sản phẩm</th><th scope="col" style="padding:8px">SL</th><th scope="col" style="padding:8px;text-align:right">Đơn giá</th><th scope="col" style="padding:8px;text-align:right">Thành tiền</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <table role="presentation" style="width:100%;margin-top:16px">${totals.map(([label, amount]) => `<tr><td style="padding:4px 8px">${label}</td><td style="padding:4px 8px;text-align:right;font-weight:bold">${amount}</td></tr>`).join("")}</table>
    <h2 style="font-size:18px">Thông tin giao hàng</h2>
    <p>${escapeHtml(order.customerName)}<br>${escapeHtml(order.phone)}<br>${escapeHtml(order.address)}</p>
    <p><strong>Phương thức thanh toán:</strong> ${payment}</p>
    <p style="margin-top:24px;color:#6b7280">Vui lòng giữ mã đơn hàng để liên hệ khi cần hỗ trợ.</p>
  </td></tr></table>
</body>
</html>`;

  return { subject, html, text };
}
