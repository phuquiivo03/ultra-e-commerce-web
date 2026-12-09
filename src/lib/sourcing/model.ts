import { normalizeVietnamesePhone } from "@/lib/auth/profile";

export const sourcingPermissions = [
  "sourcing.read",
  "sourcing.assign",
  "sourcing.manage",
  "sourcing.status.update",
  "sourcing.notes.read",
  "sourcing.notes.manage",
  "sourcing.images.read",
] as const;
export const statuses = [
  "new",
  "reviewing",
  "sourcing",
  "quoted",
  "accepted",
  "unavailable",
  "cancelled",
  "closed",
] as const;
export type SourcingStatus = (typeof statuses)[number];
export const statusLabels: Record<SourcingStatus, string> = {
  new: "Mới tiếp nhận",
  reviewing: "Đang tư vấn",
  sourcing: "Đang tìm nguồn",
  quoted: "Đã gửi báo giá",
  accepted: "Khách đã đồng ý",
  unavailable: "Không tìm được hàng",
  cancelled: "Đã hủy",
  closed: "Đã kết thúc",
};
export const transitions: Record<SourcingStatus, SourcingStatus[]> = {
  new: ["reviewing", "cancelled"],
  reviewing: ["sourcing", "unavailable", "cancelled"],
  sourcing: ["quoted", "unavailable", "cancelled"],
  quoted: ["accepted", "sourcing", "cancelled"],
  accepted: ["closed", "sourcing", "cancelled"],
  unavailable: [],
  cancelled: [],
  closed: [],
};
export const actionLabels: Partial<Record<SourcingStatus, string>> = {
  reviewing: "Tiếp nhận yêu cầu",
  sourcing: "Bắt đầu tìm nguồn",
  quoted: "Ghi nhận đã báo giá",
  accepted: "Ghi nhận khách đồng ý",
  closed: "Kết thúc yêu cầu",
  unavailable: "Không tìm được hàng",
  cancelled: "Hủy yêu cầu",
};
export function reasonRequired(from: SourcingStatus, to: SourcingStatus) {
  return (
    ["unavailable", "cancelled"].includes(to) ||
    (to === "sourcing" && ["quoted", "accepted"].includes(from))
  );
}
export const sources = [
  "search_empty",
  "navigation",
  "homepage_hero",
  "direct",
] as const;
export type SourcingSource = (typeof sources)[number];
export const sourceLabels: Record<SourcingSource, string> = {
  search_empty: "Tìm kiếm",
  navigation: "Điều hướng",
  homepage_hero: "Trang chủ",
  direct: "Truy cập trực tiếp",
};
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_IMAGES = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
export const MAX_QUANTITY = 1_000_000;
export const imageTypes = ["image/jpeg", "image/png", "image/webp"];
export type SourcingValues = {
  product_name: string;
  description: string;
  reference_url: string;
  quantity: number;
  estimated_budget: number | null;
  additional_requirements: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  source: SourcingSource;
  search_query: string;
};
export type FieldErrors = Partial<
  Record<keyof SourcingValues | "identification" | "images", string>
>;
const clean = (v: unknown) =>
  typeof v === "string" ? v.normalize("NFC").trim() : "";
export function sourcingContext(source: unknown, query: unknown) {
  const attribution = sources.includes(source as SourcingSource)
    ? (source as SourcingSource)
    : "direct";
  return {
    source: attribution,
    query:
      typeof query === "string"
        ? query
            .replace(/[\p{Cc}\p{Cf}]/gu, "")
            .trim()
            .slice(0, 160)
        : "",
  };
}
export function validateSourcing(
  input: Record<string, unknown>,
  imageCount = 0,
  maxQuantity = MAX_QUANTITY,
): { ok: true; data: SourcingValues } | { ok: false; errors: FieldErrors } {
  const data: SourcingValues = {
    product_name: clean(input.product_name),
    description: clean(input.description),
    reference_url: clean(input.reference_url),
    quantity:
      typeof input.quantity === "number" || typeof input.quantity === "string"
        ? Number(input.quantity)
        : NaN,
    estimated_budget:
      input.estimated_budget === "" || input.estimated_budget == null
        ? null
        : typeof input.estimated_budget === "number" ||
            typeof input.estimated_budget === "string"
          ? Number(input.estimated_budget)
          : NaN,
    additional_requirements: clean(input.additional_requirements),
    customer_name: clean(input.customer_name).replace(/\s+/g, " "),
    customer_phone: normalizeVietnamesePhone(clean(input.customer_phone)) ?? "",
    customer_email: clean(input.customer_email),
    source: sourcingContext(input.source, "").source,
    search_query: sourcingContext("direct", input.search_query).query,
  };
  const errors: FieldErrors = {};
  for (const [key, limit] of [
    ["product_name", 160],
    ["description", 2000],
    ["additional_requirements", 1000],
    ["customer_name", 120],
    ["customer_email", 254],
    ["reference_url", 2048],
  ] as const) {
    if (
      data[key].length > limit ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(data[key])
    )
      errors[key] = `Nội dung không hợp lệ hoặc vượt quá ${limit} ký tự.`;
  }
  if (
    !data.product_name &&
    !data.description &&
    !data.reference_url &&
    !imageCount
  )
    errors.identification =
      "Hãy cung cấp tên linh kiện, mô tả, ảnh hoặc link tham khảo để chúng mình có thể hỗ trợ.";
  if (
    !Number.isSafeInteger(data.quantity) ||
    data.quantity < 1 ||
    data.quantity > maxQuantity
  )
    errors.quantity = `Nhập số nguyên từ 1 đến ${maxQuantity.toLocaleString("vi-VN")}.`;
  if (
    data.estimated_budget !== null &&
    (!Number.isSafeInteger(data.estimated_budget) ||
      data.estimated_budget < 0 ||
      data.estimated_budget > 999_999_999_999)
  )
    errors.estimated_budget =
      "Nhập tổng ngân sách bằng VNĐ, từ 0 đến 999.999.999.999.";
  if (
    !data.customer_name ||
    !/\p{L}/u.test(data.customer_name) ||
    /[\p{Cc}\p{Cf}]/u.test(data.customer_name)
  )
    errors.customer_name = "Nhập họ và tên hợp lệ, tối đa 120 ký tự.";
  if (!data.customer_phone)
    errors.customer_phone =
      "Nhập số di động Việt Nam sử dụng Zalo (VD: 0912 345 678).";
  if (
    data.customer_email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customer_email)
  )
    errors.customer_email = "Địa chỉ email chưa hợp lệ.";
  if (data.reference_url) {
    try {
      const url = new URL(data.reference_url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password
      )
        throw Error();
    } catch {
      errors.reference_url =
        "Sử dụng link http:// hoặc https:// hợp lệ, không chứa thông tin đăng nhập.";
    }
  }
  if (
    !Number.isInteger(imageCount) ||
    imageCount < 0 ||
    imageCount > MAX_IMAGES
  )
    errors.images = "Bạn có thể gửi tối đa 5 ảnh.";
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, data };
}
export function fileError(file: { type: string; size: number }) {
  return !imageTypes.includes(file.type)
    ? "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP."
    : file.size < 1 || file.size > MAX_FILE_BYTES
      ? "Mỗi ảnh cần có dung lượng từ 1 byte đến 5 MB."
      : null;
}
export type SourcingImage = {
  id: string;
  width: number;
  height: number;
  original_filename?: string;
};
export type SourcingRequest = SourcingValues & {
  id: string;
  request_code: string;
  status: SourcingStatus;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  version: number;
  assigned_to?: string | null;
  assigned_name?: string | null;
  images: SourcingImage[];
};
export type SourcingActivity = {
  id: string;
  event_type: string;
  previous_status: SourcingStatus | null;
  new_status: SourcingStatus | null;
  created_at: string;
  actor_name?: string;
  metadata?: Record<string, string | null>;
};
export type SourcingNote = {
  id: string;
  content: string;
  author_name: string;
  created_at: string;
};
export type StaffOption = { id: string; name: string };
export type SourcingDetail = {
  request: SourcingRequest;
  activity: SourcingActivity[];
  notes?: SourcingNote[];
  historyTotal: number;
  notesTotal?: number;
  staff?: StaffOption[];
  capabilities?: Partial<Record<(typeof sourcingPermissions)[number], boolean>>;
};
export type SourcingFilters = {
  status: string;
  assigned: string;
  source: string;
  from: string;
  to: string;
  sort: string;
  page: number;
};
export function parseSourcingFilters(
  input: Record<string, unknown>,
): SourcingFilters {
  const str = (k: string) =>
    typeof input[k] === "string" ? String(input[k]) : "";
  const day = (k: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(str(k)) && Number.isFinite(Date.parse(str(k)))
      ? str(k)
      : "";
  return {
    status: statuses.includes(str("status") as SourcingStatus)
      ? str("status")
      : "",
    assigned:
      UUID.test(str("assigned")) || str("assigned") === "unassigned"
        ? str("assigned")
        : "",
    source: sources.includes(str("source") as SourcingSource)
      ? str("source")
      : "",
    from: day("from"),
    to: day("to"),
    sort: str("sort") === "oldest" ? "oldest" : "newest",
    page: Math.max(1, Math.min(100000, Math.floor(Number(input.page) || 1))),
  };
}
export type SourcingList = {
  requests: SourcingRequest[];
  total: number;
  stats?: { new: number; processing: number; quoted: number; accepted: number };
  staff?: StaffOption[];
};
export const sourcingDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
export const requestSummary = (
  r: Pick<SourcingValues, "product_name" | "description">,
) =>
  r.product_name ||
  r.description?.slice(0, 100) ||
  "Linh kiện theo hình ảnh / link tham khảo";
