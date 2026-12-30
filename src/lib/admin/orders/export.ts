import writeXlsxFile, { type Cell, type Row } from "write-excel-file/node";
import { methodLabels, paymentLabels } from "./model";
import { orderStatusLabels } from "@/lib/orders";

export type ExportData = {
  pii: boolean;
  orders: {
    code: string;
    createdAt: string;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    subtotal: number;
    shippingFee: number;
    discount: number;
    total: number;
    paymentMethod: string;
    paymentStatus: string;
    status: string;
    shippingName: string | null;
    carrier: string | null;
    tracking: string | null;
    deliveredAt: string | null;
    items: {
      sku: string | null;
      name: string;
      variant: string | null;
      quantity: number;
      price: number;
    }[];
  }[];
};
const exportDate = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
// Explicit String cells serialize as strings, never as formula nodes.
// This preserves phone/SKU prefixes including +, -, = and @ literally.
const textCell = (v: string | null): Cell => ({
  type: String,
  value: v ?? "",
  wrap: true,
});
const numberCell = (v: number): Cell => ({
  type: Number,
  value: v,
  format: "#,##0",
});
const header = (labels: string[]): Row =>
  labels.map((value) => ({
    type: String,
    value,
    fontWeight: "bold",
    wrap: true,
  }));
export function exportSheets(data: ExportData) {
  const orderHeaders = [
    "Mã đơn hàng",
    "Ngày đặt hàng",
    "Tên khách hàng",
    "Số điện thoại",
    ...(data.pii ? ["Email", "Địa chỉ giao hàng"] : []),
    "Số mặt hàng",
    "Tổng số lượng",
    "Tạm tính",
    "Phí vận chuyển",
    "Giảm giá",
    "Tổng tiền",
    "Phương thức thanh toán",
    "Trạng thái thanh toán",
    "Trạng thái đơn hàng",
    "Phương thức vận chuyển",
    "Đơn vị vận chuyển",
    "Mã vận đơn",
    "Ngày giao hàng",
  ];
  const orders: Row[] = [header(orderHeaders)];
  const hasSku = data.orders.some((order) => order.items.some((item) => item.sku));
  const items: Row[] = [
    header([
      "Mã đơn hàng",
      ...(hasSku ? ["SKU"] : []),
      "Tên sản phẩm",
      "Biến thể",
      "Số lượng",
      "Đơn giá",
      "Thành tiền",
    ]),
  ];
  for (const o of data.orders) {
    orders.push([
      textCell(o.code),
      textCell(exportDate.format(new Date(o.createdAt))),
      textCell(o.name),
      textCell(o.phone),
      ...(data.pii ? [textCell(o.email), textCell(o.address)] : []),
      numberCell(o.items.length),
      numberCell(o.items.reduce((n, i) => n + i.quantity, 0)),
      ...[o.subtotal, o.shippingFee, o.discount, o.total].map(numberCell),
      textCell(methodLabels[o.paymentMethod] ?? o.paymentMethod),
      textCell(paymentLabels[o.paymentStatus] ?? o.paymentStatus),
      textCell(orderStatusLabels[o.status] ?? o.status),
      textCell(o.shippingName),
      textCell(o.carrier),
      textCell(o.tracking),
      textCell(
        o.deliveredAt ? exportDate.format(new Date(o.deliveredAt)) : null,
      ),
    ]);
    for (const i of o.items)
      items.push([
        textCell(o.code),
        ...(hasSku ? [textCell(i.sku)] : []),
        textCell(i.name),
        textCell(i.variant),
        numberCell(i.quantity),
        numberCell(i.price),
        numberCell(i.quantity * i.price),
      ]);
  }
  return [
    {
      sheet: "Đơn hàng",
      data: orders,
      columns: orderHeaders.map((_, i) => ({ width: i === 2 ? 30 : 24 })),
      stickyRowsCount: 1,
    },
    {
      sheet: "Chi tiết sản phẩm",
      data: items,
      columns: [24, ...(hasSku ? [24] : []), 45, 30, 15, 20, 20].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
  ];
}
export async function createOrderWorkbook(data: ExportData) {
  return writeXlsxFile(exportSheets(data)).toBuffer();
}
