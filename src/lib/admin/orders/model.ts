import type { PaymentBank } from "@/lib/payments/vietqr";
import { orderStatuses, type OrderStatus } from "@/lib/orders";
import type { Permission } from "@/lib/auth/permissions";

export const paymentLabels: Record<string, string> = {
  pending: "Chờ thanh toán",
  paid: "Đã thanh toán",
  failed: "Thanh toán thất bại",
};
export const methodLabels: Record<string, string> = {
  cod: "Thanh toán khi nhận hàng",
  bank_transfer: "Chuyển khoản ngân hàng (VietQR)",
  store: "Thanh toán tại cửa hàng",
};
export const sortLabels = {
  newest: "Mới nhất",
  oldest: "Cũ nhất",
  total_desc: "Tổng tiền cao nhất",
  total_asc: "Tổng tiền thấp nhất",
};
export const metricLabels: Record<string, string> = {
  created_today: "Đơn hàng hôm nay",
  delivered_today: "Đã giao hôm nay",
};
export const nextSteps: Partial<
  Record<OrderStatus, { action: string; label: string; permission: Permission }>
> = {
  new: {
    action: "confirm",
    label: "Xác nhận đơn hàng",
    permission: "orders.confirm",
  },
  confirmed: {
    action: "pack",
    label: "Bắt đầu đóng gói",
    permission: "orders.pack",
  },
  packing: {
    action: "ship",
    label: "Bàn giao vận chuyển",
    permission: "orders.ship",
  },
  shipping: {
    action: "complete",
    label: "Xác nhận đã giao",
    permission: "orders.complete",
  },
};
export const eventLabels: Record<string, string> = {
  payment_reported: "Khách hàng đã báo chuyển khoản",
  packing_checked: "Đã kiểm đủ sản phẩm",
  packing_discrepancy: "Báo sai lệch kiểm hàng",
  packing_resolved: "Giải quyết sai lệch",
  packing_completed: "Hoàn tất đóng gói",
  packing_reopened: "Mở lại đóng gói",
  shipment_updated: "Sửa vận đơn",
  email_retry: "Thử lại email thất bại",
  email_resend: "Chủ động gửi lại email",
  created: "Đã đặt hàng",
  confirmed: "Đã xác nhận",
  packing: "Bắt đầu đóng gói",
  shipping: "Bàn giao vận chuyển",
  delivered: "Đã giao hàng",
  cancelled: "Đã hủy đơn hàng",
  payment_confirmed: "Xác nhận thanh toán",
  note_added: "Thêm ghi chú nội bộ",
};
export const actorLabels: Record<string, string> = {
  staff: "Nhân viên",
  customer: "Khách hàng",
  guest: "Khách vãng lai",
  system: "Hệ thống",
};
export const omsDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
export function businessDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export type OrderFilters = {
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentReported?: string;
  paymentReview?: string;
  shippingMethod?: string;
  from?: string;
  to?: string;
  metric?: string;
  sort: keyof typeof sortLabels;
  page: number;
  pageSize: number;
};
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export function parseOrderFilters(raw: Record<string, unknown>): OrderFilters {
  const pick = (key: string, values: readonly string[]) =>
    typeof raw[key] === "string" && values.includes(raw[key])
      ? (raw[key] as string)
      : undefined;
  const day = (key: string) => {
    const value = raw[key];
    if (typeof value !== "string" || !datePattern.test(value)) return undefined;
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value &&
      value >= "1900-01-01" &&
      value <= "9998-12-31"
      ? value
      : undefined;
  };
  let from = day("from"),
    to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  const page = Number(raw.page);
  return {
    status: pick("status", orderStatuses),
    paymentStatus: pick("paymentStatus", ["pending", "paid", "failed"]),
    paymentReview: pick("paymentReview", ["due"]),
    paymentReported: pick("paymentReported", ["yes"]),
    paymentMethod: pick("paymentMethod", ["cod", "bank_transfer", "store"]),
    shippingMethod:
      typeof raw.shippingMethod === "string" &&
      uuidPattern.test(raw.shippingMethod)
        ? raw.shippingMethod
        : undefined,
    from,
    to,
    metric: pick("metric", ["created_today", "delivered_today"]),
    sort: (pick("sort", Object.keys(sortLabels)) ??
      "newest") as OrderFilters["sort"],
    page: Number.isSafeInteger(page) && page >= 1 && page <= 1000000 ? page : 1,
    pageSize: [20, 50, 100].includes(Number(raw.pageSize))
      ? Number(raw.pageSize)
      : 20,
  };
}
export function orderFilterQuery(filters: OrderFilters) {
  return new URLSearchParams(
    Object.entries(filters)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  ).toString();
}
export type OrderRow = {
  id: string;
  lookup_code: string;
  created_at: string;
  customer_name: string;
  phone: string;
  is_guest: boolean;
  total: number;
  payment_method: string;
  payment_status: string;
  status: OrderStatus;
  shipping_name: string | null;
  version: number;
  inventory_status: string;
  payment_reference?: string | null;
  payment_reported_at?: string | null;
  payment_bank_snapshot?: PaymentBank | null;
  item_count: number;
  quantity: number;
};
export type OrderListResult = {
  reviewAfterHours?: number | null;
  orders: OrderRow[];
  total: number;
  counts: Partial<Record<OrderStatus, number>>;
  stats: {
    created_today: number;
    new: number;
    confirmed: number;
    packing: number;
    shipping: number;
    delivered_today: number;
    delivered_unknown: number;
  };
  shippingMethods: { id: string; name: string }[];
};
export type OrderNote = {
  id: string;
  author_name_snapshot: string;
  content: string;
  created_at: string;
};
export type OrderActivity = {
  id: string;
  event_type: string;
  actor_type: string;
  actor_name_snapshot: string;
  previous_status: string | null;
  new_status: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};
export type History<T> = { rows: T[]; total: number };
export type OrderDetail = Omit<OrderRow, "item_count" | "quantity"> & {
  updated_at: string | null;
  email: string | null;
  address: string;
  note: string | null;
  subtotal: number;
  shipping_fee: number;
  discount: number;
  coupon_code?: string | null;
  confirmed_at: string | null;
  packing_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  shipping_estimate: string | null;
  shipping_is_test: boolean | null;
  items: {
    id: string;
    product_name: string;
    variant_name: string | null;
    sku_snapshot: string | null;
    price: number;
    quantity: number;
    image: string | null;
  }[];
  payment: {
    amount: number;
    transaction_reference: string | null;
    confirmed_at: string;
    actor_name_snapshot: string;
    verification_note: string | null;
  } | null;
  notes: History<OrderNote> | null;
  activity: History<OrderActivity> | null;
};
export function operationBlock(
  order: Pick<
    OrderRow,
    "payment_method" | "payment_status" | "inventory_status"
  >,
) {
  if (order.inventory_status !== "deducted")
    return "Đơn hàng cần được đối soát tồn kho trước khi xử lý.";
  if (!["cod", "bank_transfer"].includes(order.payment_method))
    return "Phương thức thanh toán này chưa hỗ trợ xử lý trong giai đoạn hiện tại.";
  if (
    order.payment_method === "bank_transfer" &&
    order.payment_status !== "paid"
  )
    return "Cần xác nhận đã nhận đủ tiền chuyển khoản trước khi xử lý đơn hàng.";
  return null;
}
export function cancellationAllowed(
  order: Pick<OrderRow, "status" | "payment_status" | "inventory_status">,
) {
  return (
    ["new", "confirmed", "packing"].includes(order.status) &&
    order.payment_status !== "paid" &&
    order.inventory_status === "deducted"
  );
}
