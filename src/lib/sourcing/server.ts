import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import {
  AuthorizationError,
  requirePermission,
} from "@/lib/auth/authorization";
import {
  createPrivilegedSupabase,
  verifiedIdentity,
} from "@/lib/supabase/server";
import { guestContext, rateLimit, RequestError } from "@/lib/server/security";
import type { Json } from "@/lib/supabase/database.types";
import type { SourcingDetail, SourcingFilters, SourcingList } from "./model";
import { MAX_QUANTITY, MAX_TOTAL_BYTES, UUID } from "./model";

export const SOURCING_BUCKET = "sourcing-request-images";
export function sourcingLimits() {
  const value = (key: string, fallback: number, max: number) => {
    const n = Number(process.env[key]);
    return Number.isSafeInteger(n) && n > 0 ? Math.min(n, max) : fallback;
  };
  return {
    maxQuantity: value("SOURCING_MAX_QUANTITY", MAX_QUANTITY, MAX_QUANTITY),
    maxTotalBytes: value(
      "SOURCING_MAX_UPLOAD_BYTES",
      MAX_TOTAL_BYTES,
      25 * 1024 * 1024,
    ),
  };
}
export function shopZaloUrl() {
  const value = process.env.PAYMENT_ZALO_URL?.trim() ?? "";
  return /^https:\/\/zalo\.me\/[A-Za-z0-9_-]{3,100}$/.test(value)
    ? value
    : null;
}
export const asJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Json;
export function sourcingRpcError(error: { message: string; code?: string }) {
  const messages: Record<string, string> = {
    FORBIDDEN: "Bạn không có quyền truy cập yêu cầu này.",
    CONFLICT:
      "Yêu cầu vừa được nhân viên khác cập nhật. Hãy tải lại dữ liệu trước khi tiếp tục.",
    IDEMPOTENCY_CHANGED:
      "Phiên gửi này đã được dùng với nội dung khác. Hãy kiểm tra yêu cầu đã gửi trước khi tạo phiên mới.",
    INTENT_EXPIRED:
      "Phiên tải ảnh đã hết hạn. Hãy tạo phiên gửi mới; nội dung biểu mẫu vẫn được giữ.",
    INVALID_IMAGE: "Ảnh chưa tải xong hoặc không thuộc phiên gửi này.",
    UPLOAD_LIMIT:
      "Đã đạt giới hạn số ảnh hoặc tổng dung lượng. Hãy xóa bớt ảnh.",
    IDENTIFICATION_REQUIRED:
      "Hãy cung cấp tên linh kiện, mô tả, ảnh hoặc link tham khảo.",
    INVALID_TRANSITION:
      "Thao tác không phù hợp với trạng thái hiện tại. Hãy tải lại dữ liệu.",
    REASON_REQUIRED: "Nhập lý do có ít nhất 5 ký tự.",
    INVALID_STAFF: "Nhân viên này không còn đủ quyền phụ trách yêu cầu.",
    CONFIRMATION_REQUIRED: "Vui lòng xác nhận thao tác kết thúc yêu cầu.",
    INVALID_NOTE: "Ghi chú cần có từ 1 đến 2.000 ký tự.",
    UNCHANGED: "Thông tin chưa có thay đổi.",
    NOT_FOUND: "Không tìm thấy yêu cầu.",
  };
  return new RequestError(
    messages[error.message] ??
      "Chưa thể xử lý yêu cầu. Vui lòng thử lại; nội dung của bạn vẫn được giữ.",
    error.code === "42501" ? 403 : error.code === "PGRST202" ? 503 : 409,
  );
}
export async function sourcingIdentity(create = false) {
  const [guest, user] = await Promise.all([
    guestContext(create),
    verifiedIdentity(),
  ]);
  return { guest, user, client: createPrivilegedSupabase() };
}
export async function customerSourcingDetail(id: string) {
  if (!UUID.test(id)) return null;
  const { guest, user, client } = await sourcingIdentity();
  if (!user && !guest) return null;
  if (!user)
    await rateLimit(
      new Request(`${process.env.MACHMO_SITE_ORIGIN}/sourcing/requests/${id}`, {
        headers: await headers(),
      }),
      "sourcing_lookup",
      40,
      60,
      guest?.hash,
    );
  const result = await client.rpc("customer_sourcing_detail", {
    p_id: id,
    p_user: user?.id ?? undefined,
    p_session: guest?.hash ?? "",
  });
  if (result.error) throw new Error("Không thể tải yêu cầu. Vui lòng thử lại.");
  return result.data as unknown as SourcingDetail | null;
}
export async function sourcingAdminContext(page = false) {
  try {
    const ctx = await requirePermission("admin.access");
    const { data, error } = await ctx.client.rpc("has_permission", {
      p_permission: "sourcing.read",
    });
    if (error) throw new Error("Không thể kiểm tra quyền tìm linh kiện.");
    if (!data) throw new AuthorizationError(403);
    return ctx;
  } catch (e) {
    if (page && e instanceof AuthorizationError) {
      if (e.status === 401) redirect("/login?next=%2Fadmin%2Fsourcing");
      forbidden();
    }
    throw e;
  }
}
export async function sourcingAdminList(
  ctx: Awaited<ReturnType<typeof sourcingAdminContext>>,
  filters: SourcingFilters,
  search = "",
) {
  const { data, error } = await ctx.client.rpc("admin_sourcing_list", {
    p_filters: asJson(filters),
    p_search: search,
  });
  if (error) throw sourcingRpcError(error);
  return data as unknown as SourcingList;
}
export async function sourcingAdminDetail(
  ctx: Awaited<ReturnType<typeof sourcingAdminContext>>,
  id: string,
  offset = 0,
) {
  if (!UUID.test(id)) return null;
  const { data, error } = await ctx.client.rpc("admin_sourcing_detail", {
    p_id: id,
    p_offset: offset,
  });
  if (error) throw sourcingRpcError(error);
  return data as unknown as SourcingDetail | null;
}
