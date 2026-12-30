import { operationBlock, uuidPattern, type OrderRow } from "./model";

export const p1Permissions = [
  "orders.bulk.confirm",
  "orders.bulk.pack",
  "orders.picking.read",
  "orders.packing.manage",
  "orders.packing.reopen",
  "orders.shipments.read",
  "orders.shipments.manage",
  "orders.print",
  "orders.export",
  "orders.export.pii",
  "orders.email.read",
  "orders.email.retry",
  "orders.email.resend",
] as const;
export type PackingCheck = {
  order_item_id: string;
  checked_quantity: number;
  discrepancy_type: string | null;
  discrepancy_note: string | null;
  version: number;
};
export type PackingDraft = PackingCheck & { resolution_note?: string };
export type PackingSubmission = {
  completed: boolean;
  version: number;
  packedAt: string | null;
  checks: PackingCheck[];
  issues: {
    order_item_id: string;
    product_name: string;
    required_quantity: number;
    checked_quantity: number;
    discrepancy_type: string | null;
  }[];
};
export type Shipment = {
  responsible_name: string;
  delivery_kind: "carrier" | "local" | "pickup";
  carrier_name: string;
  tracking_number: string | null;
  tracking_url: string | null;
  estimated_delivery_at: string | null;
  handed_over_at: string;
  delivered_at: string | null;
  internal_note: string | null;
};
export type EmailJob = {
  id: string;
  email_type: string;
  recipient: string;
  status: "pending" | "processing" | "sent" | "failed";
  attempt_count: number;
  created_at: string;
  last_attempt_at: string | null;
  sent_at: string | null;
  last_error_code: string | null;
};
export type OrderOperations = {
  packed_at: string | null;
  checks: PackingCheck[];
  shipment: Shipment | null;
  emails: { rows: EmailJob[]; total: number } | null;
};
export type DocumentOrder = {
  id: string;
  code: string;
  createdAt: string;
  name: string;
  phone: string;
  address: string;
  note: string | null;
  shippingName: string | null;
  total: number | null;
  subtotal: number | null;
  shippingFee: number | null;
  discount: number | null;
  items: {
    id: string;
    variantId: string | null;
    sku: string | null;
    name: string;
    variant: string | null;
    quantity: number;
    price: number | null;
  }[];
};
export type PickingRow = {
  key: string;
  sku: string | null;
  name: string;
  variant: string | null;
  quantity: number;
  allocations: { code: string; quantity: number }[];
};
export function aggregatePicking(orders: DocumentOrder[]): PickingRow[] {
  const rows = new Map<string, PickingRow>();
  for (const order of orders)
    for (const item of order.items) {
      // A variant's identity wins; SKU + historical variant separates legacy
      // variants. Items with neither identity are deliberately kept separate.
      const key = item.variantId
        ? `variant:${item.variantId}`
        : item.sku
          ? `sku:${JSON.stringify([item.sku, item.variant])}`
          : `item:${item.id}`;
      const row = rows.get(key) ?? {
        key,
        sku: item.sku,
        name: item.name,
        variant: item.variant,
        quantity: 0,
        allocations: [],
      };
      row.sku ??= item.sku;
      row.quantity += item.quantity;
      const allocation = row.allocations.find((a) => a.code === order.code);
      if (allocation) allocation.quantity += item.quantity;
      else row.allocations.push({ code: order.code, quantity: item.quantity });
      rows.set(key, row);
    }
  return [...rows.values()].sort((a, b) =>
    (a.sku ?? a.name).localeCompare(b.sku ?? b.name, "vi"),
  );
}
export function selectionIds(value: unknown, limit = 50): string[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > limit ||
    value.some((id) => typeof id !== "string" || !uuidPattern.test(id)) ||
    new Set(value).size !== value.length
  )
    throw new Error(`Chọn từ 1 đến ${limit} đơn hàng khác nhau.`);
  return value;
}
export function bulkBlock(order: OrderRow, action: "confirm" | "pack") {
  if (order.status !== (action === "confirm" ? "new" : "confirmed"))
    return "Trạng thái đơn hàng không phù hợp.";
  return operationBlock(order);
}
export type BulkResult = {
  successful: { id: string }[];
  skipped: { id: string; reason: string }[];
  failed: { id: string; reason: string }[];
};
export const p1Errors: Record<string, string> = {
  PACKING_SELECTION_INVALID:
    "Danh sách kiểm hàng không khớp với đơn hàng. Hãy tải lại dữ liệu.",
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng.",
  LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION:
    "Đơn hàng cũ cần đối soát tồn kho trước khi xử lý.",
  UNSUPPORTED_PAYMENT_METHOD: "Phương thức thanh toán này chưa hỗ trợ xử lý.",
  ORDER_CONFLICT: "Dữ liệu vừa thay đổi. Hãy tải lại trước khi tiếp tục.",
  INVALID_TRANSITION: "Trạng thái đơn hàng đã thay đổi hoặc không phù hợp.",
  BANK_PAYMENT_REQUIRED: "Cần xác nhận đã nhận đủ tiền chuyển khoản.",
  PACKING_QUANTITY:
    "Số lượng kiểm tra phải là số nguyên từ 0 đến số lượng đã mua.",
  PACKING_INCOMPLETE:
    "Cần kiểm đủ tất cả sản phẩm và giải quyết mọi sai lệch trước khi hoàn tất đóng gói và bàn giao.",
  PACKING_LOCKED: "Đã hoàn tất đóng gói. Cần mở lại để chỉnh sửa.",
  PACKING_NOT_EDITABLE: "Chỉ sửa kiểm hàng khi đơn đang đóng gói.",
  REOPEN_REASON_REQUIRED: "Chỉ mở lại đơn đã đóng gói và cần nhập lý do.",
  DISCREPANCY_NOTE_REQUIRED:
    "Chọn loại sai lệch và nhập ghi chú giải thích (tối đa 1.000 ký tự).",
  SHIPMENT_REQUIRED:
    "Nhập đơn vị vận chuyển và mã vận đơn; giao nội bộ hoặc nhận tại cửa hàng được miễn mã vận đơn.",
  SHIPMENT_NOT_EDITABLE: "Chỉ sửa vận đơn khi đơn đang giao hàng.",
  SHIPMENT_DATE_INVALID: "Ngày giao dự kiến không được trước ngày đặt hàng.",
  TRACKING_URL_INVALID:
    "Liên kết phải dùng HTTPS và tên miền hãng vận chuyển được hỗ trợ.",
  DOCUMENT_SELECTION_INVALID:
    "Có đơn không tồn tại hoặc không phù hợp. Phiếu lấy hàng chỉ nhận đơn đã xác nhận hoặc đang đóng gói.",
  EXPORT_LIMIT:
    "Vượt giới hạn xuất dữ liệu. Hãy thu hẹp khoảng ngày hoặc bộ lọc.",
  EXPORT_SELECTION_INVALID:
    "Không có đơn hàng phù hợp hoặc lựa chọn không hợp lệ.",
  EMAIL_NOT_RETRYABLE: "Chỉ thử lại thông báo đã thất bại.",
  EMAIL_IDEMPOTENCY_EXPIRED:
    "Đã quá thời hạn thử lại an toàn. Cần kiểm tra trạng thái tại nhà cung cấp trước khi xử lý tiếp.",
  EMAIL_STATUS_OUTDATED:
    "Chỉ gửi lại thông báo đã gửi ứng với trạng thái hiện tại của đơn hàng.",
  EMAIL_RATE_LIMIT:
    "Đã có email chờ gửi hoặc đã đạt giới hạn gửi lại. Vui lòng thử sau.",
  EMAIL_NO_RECIPIENT: "Đơn hàng không có email nhận thông báo.",
};
export function safeOperationError(error: { code?: string; message: string }) {
  if (error.code === "42501")
    return "Bạn không có quyền thực hiện thao tác này.";
  if (error.code === "23505") return "Mã vận đơn hoặc bản ghi đã được sử dụng.";
  return (
    p1Errors[error.message] ??
    "Không thể xử lý. Hãy tải lại dữ liệu và thử lại."
  );
}
