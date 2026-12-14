import { currency } from "@/lib/format";
import type { EmailContent } from "../types";

export type OrderStatusEmailData = {
  code: string;
  customerName: string;
  createdAt: string;
  total: number;
  paymentPaid: boolean;
  paymentMethod: string;
  reason: string | null;
  shipment: {
    carrier: string;
    trackingNumber: string | null;
    trackingUrl: string | null;
    estimatedDeliveryAt: string | null;
  } | null;
  items: {
    name: string;
    variant: string | null;
    sku: string | null;
    quantity: number;
    unitPrice: number;
  }[];
};
export const statusEmailTitles: Record<string, string> = {
  confirmed: "Đơn hàng đã được xác nhận",
  shipping: "Đơn hàng đang được giao",
  delivered: "Đơn hàng đã giao thành công",
  cancelled: "Thông báo hủy đơn hàng",
};
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function orderStatusEmail(
  type: string,
  order: OrderStatusEmailData,
  origin?: string,
): EmailContent {
  const title = statusEmailTitles[type];
  if (!title) throw new Error("invalid_email_type");
  const paragraphs = [
    `Xin chào ${order.customerName},`,
    type === "confirmed"
      ? "Cửa hàng đã xác nhận đơn hàng và sẽ chuẩn bị sản phẩm của bạn."
      : type === "shipping"
        ? "Nhân viên đã xác nhận bàn giao đơn hàng để vận chuyển."
        : type === "delivered"
          ? "Đơn hàng của bạn đã được ghi nhận giao thành công."
          : order.reason ||
            "Đơn hàng đã được hủy. Vui lòng liên hệ cửa hàng nếu cần thêm thông tin.",
    ...(type === "delivered"
      ? [
          order.paymentPaid
            ? "Đơn hàng đã được xác nhận thanh toán."
            : "Hệ thống chưa ghi nhận xác nhận thanh toán cho đơn hàng này.",
        ]
      : []),
  ];
  const shipment = type === "shipping" ? order.shipment : null;
  const info = [
    `Mã đơn hàng: ${order.code}`,
    `Tổng đơn hàng: ${currency.format(order.total)}`,
    ...(type === "confirmed" && order.paymentMethod === "bank_transfer" && order.paymentPaid ? [
      "Phương thức: Chuyển khoản ngân hàng.", "Trạng thái thanh toán: Đã thanh toán.", "Trạng thái đơn hàng: Đã xác nhận.", `Số tiền đã xác minh: ${currency.format(order.total)}`,
    ] : []),
    ...(shipment
      ? [
          `Đơn vị vận chuyển: ${shipment.carrier}`,
          ...(shipment.trackingNumber
            ? [`Mã vận đơn: ${shipment.trackingNumber}`]
            : []),
          ...(shipment.estimatedDeliveryAt
            ? [
                `Dự kiến giao: ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(shipment.estimatedDeliveryAt))}`,
              ]
            : []),
        ]
      : []),
  ];
  let trackingUrl: string | undefined;
  if (
    shipment?.trackingUrl &&
    /^https:\/\/([a-z0-9-]+\.)*(ghn\.vn|ghn\.online|giaohangtietkiem\.vn|viettelpost\.vn|vnpost\.vn|jtexpress\.vn|ninjavan\.co|best-inc\.vn|spx\.vn)(\/[^\s<>"\\]*)?$/.test(
      shipment.trackingUrl,
    )
  )
    trackingUrl = shipment.trackingUrl;
  let siteUrl: string | undefined;
  if (origin) {
    const u = new URL(origin);
    if (
      u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(u.hostname))
    )
      siteUrl = new URL("/track-order", u.origin).href;
  }
  const itemLines = order.items.map(
    (i) =>
      `${i.name}${i.variant ? ` · ${i.variant}` : ""}${i.sku ? ` · SKU: ${i.sku}` : ""} · ${i.quantity} × ${currency.format(i.unitPrice)}`,
  );
  const text = [
    title,
    "",
    ...paragraphs,
    "",
    ...info,
    "",
    ...itemLines,
    ...(trackingUrl ? ["", `Theo dõi vận chuyển: ${trackingUrl}`] : []),
    ...(siteUrl ? ["", `Tra cứu đơn hàng: ${siteUrl}`] : []),
    "",
    "Cảm ơn bạn đã đồng hành cùng VOLT Store!",
    "VOLT Store — Ý tưởng của bạn, bắt đầu từ đây.",
  ].join("\n");
  // Palette and table layout follow the existing order confirmation template.
  const html = `<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"></head><body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif;color:#1f2937"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff"><tr><td style="background:#172c42;color:#ffffff;padding:24px;font-size:24px;font-weight:700">VOLT Store</td></tr><tr><td style="padding:24px"><h1 style="font-size:22px;color:#c2410c">${escape(title)}</h1>${paragraphs.map((p) => `<p style="font-size:14px;line-height:1.7">${escape(p)}</p>`).join("")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0"><tr><td style="padding:16px">${info.map((p) => `<p style="margin:6px 0;font-size:14px">${escape(p)}</p>`).join("")}</td></tr></table><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemLines.map((p) => `<tr><td style="padding:14px 0;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.6;word-break:break-word">${escape(p)}</td></tr>`).join("")}</table>${trackingUrl ? `<p><a style="color:#c2410c" href="${escape(trackingUrl)}">Theo dõi vận chuyển</a></p>` : ""}${siteUrl ? `<p><a style="color:#c2410c" href="${escape(siteUrl)}">Tra cứu đơn hàng</a></p>` : ""}</td></tr><tr><td style="padding:24px;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.7">Cảm ơn bạn đã đồng hành cùng VOLT Store!<br>VOLT Store — Ý tưởng của bạn, bắt đầu từ đây.</td></tr></table></td></tr></table></body></html>`;
  return { subject: `[VOLT Store] ${title}`, html, text };
}
