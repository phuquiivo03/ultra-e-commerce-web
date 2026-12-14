import "server-only";
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { AuthorizationError } from "@/lib/auth/authorization";
import {
  createPrivilegedSupabase,
  deploymentEnvironment,
  verifiedIdentity,
} from "@/lib/supabase/server";
import {
  isLocalStagingDevelopment,
  sameLoopbackOrigin,
} from "./runtime-policy";
export class RequestError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code?: string,
  ) {
    super(message);
  }
}
export function secretKey() {
  const key = process.env.MACHMO_GUEST_SIGNING_KEY;
  if (!key || key.length < 64)
    throw new Error(
      "MACHMO_GUEST_SIGNING_KEY must contain at least 64 characters",
    );
  return key;
}
export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
function sign(value: string) {
  return createHmac("sha256", secretKey()).update(value).digest("base64url");
}
export function checkOrigin(request: Request, options: { requireJson?: boolean } = {}) {
  const environment = deploymentEnvironment();
  const localDevelopment = isLocalStagingDevelopment(process.env);
  const expected =
    process.env.MACHMO_SITE_ORIGIN ??
    (environment === "local" ? new URL(request.url).origin : undefined);
  if (!expected) throw new Error("MACHMO_SITE_ORIGIN is required");
  if (
    localDevelopment &&
    !sameLoopbackOrigin(new URL(request.url).origin, expected)
  )
    throw new RequestError("Nguồn yêu cầu không hợp lệ.", 403);
  const incoming = request.headers.get("origin");
  let accepted = incoming === expected;
  if (
    !accepted &&
    ((environment === "local" && !process.env.MACHMO_SITE_ORIGIN) ||
      localDevelopment) &&
    incoming
  ) {
    try {
      accepted = sameLoopbackOrigin(
        incoming,
        localDevelopment ? expected : new URL(request.url).origin,
      );
    } catch {}
  }
  if (!accepted) throw new RequestError("Nguồn yêu cầu không hợp lệ.", 403);
  if (options.requireJson !== false && !request.headers.get("content-type")?.startsWith("application/json"))
    throw new RequestError("Yêu cầu JSON là bắt buộc.", 415);
}
export async function readJson(
  request: Request,
  maxBytes = 16384,
): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("Yêu cầu trống.");
  const chunks: Uint8Array[] = [];
  let count = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.length;
    if (count > maxBytes) {
      await reader.cancel();
      throw new RequestError("Yêu cầu quá lớn.", 413);
    }
    chunks.push(value);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value;
  } catch {
    throw new RequestError("Nội dung JSON không hợp lệ.");
  }
}
export async function guestContext(create = false) {
  const jar = await cookies();
  const local =
    deploymentEnvironment() === "local" ||
    isLocalStagingDevelopment(process.env);
  const name = local ? "machmo_guest" : "__Host-machmo_guest";
  const raw = jar.get(name)?.value;
  const now = Math.floor(Date.now() / 1000);
  const lifetime = 60 * 60 * 24 * 30;
  if (raw) {
    const [version, issued, session, signature] = raw.split(".");
    const timestamp = Number(issued);
    if (
      version === "v2" &&
      Number.isSafeInteger(timestamp) &&
      timestamp <= now + 300 &&
      timestamp >= now - lifetime &&
      /^[A-Za-z0-9_-]{43}$/.test(session ?? "") &&
      signature
    ) {
      const expected = Buffer.from(sign(`v2.${issued}.${session}`));
      const received = Buffer.from(signature);
      if (
        expected.length === received.length &&
        timingSafeEqual(expected, received)
      )
        return { session, hash: digest(session) };
    }
  }
  if (!create) return null;
  const session = randomBytes(32).toString("base64url");
  const payload = `v2.${now}.${session}`;
  jar.set(name, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: !local,
    sameSite: "lax",
    path: "/",
    maxAge: lifetime,
  });
  return { session, hash: digest(session) };
}
export function orderProof(session: string, key: string) {
  return createHmac("sha256", secretKey())
    .update(`order:${session}:${key}`)
    .digest("base64url");
}
export async function rateLimit(
  request: Request,
  action: string,
  limit: number,
  seconds: number,
  sessionHash?: string,
) {
  const environment = deploymentEnvironment();
  const localDevelopment = isLocalStagingDevelopment(process.env);
  if (
    localDevelopment &&
    !sameLoopbackOrigin(
      new URL(request.url).origin,
      process.env.MACHMO_SITE_ORIGIN!,
    )
  )
    throw new RequestError("Nguồn yêu cầu không hợp lệ.", 403);
  const header = process.env.MACHMO_TRUSTED_IP_HEADER;
  // A loopback dev server has no trusted reverse proxy. Never trust a client
  // supplied forwarding header there; hosted staging/production stay unchanged.
  const ip = localDevelopment
    ? "loopback"
    : header
      ? request.headers.get(header)
      : environment === "local"
        ? "loopback"
        : null;
  if (!ip || ip.length > 100 || ip.includes(",") || !/^[\w.:\-]+$/.test(ip))
    throw new RequestError("Chưa cấu hình giới hạn truy cập.", 503);
  const client = createPrivilegedSupabase();
  for (const key of [
    `ip:${ip}`,
    ...(sessionHash ? [`session:${sessionHash}`] : []),
  ]) {
    const bucket = `${action}:${createHmac("sha256", secretKey()).update(key).digest("hex")}`;
    const { data, error } = await client.rpc("consume_rate_limit", {
      p_bucket: bucket,
      p_limit: limit,
      p_seconds: seconds,
    });
    if (error)
      throw new RequestError("Chưa thể kiểm tra giới hạn truy cập.", 503);
    if (!data)
      throw new RequestError(
        "Bạn thao tác quá nhanh. Vui lòng thử lại sau.",
        429,
      );
  }
}
export async function orderAccess(request: Request, action: string) {
  checkOrigin(request);
  const guest = await guestContext();
  await rateLimit(request, action, 40, 60, guest?.hash);
  const user = await verifiedIdentity();
  return { guest, user, client: createPrivilegedSupabase() };
}
export const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie, Origin",
};
export function publicError(error: unknown) {
  if (error instanceof AuthorizationError)
    return {
      message: error.status === 401 ? "Vui lòng đăng nhập để tiếp tục." : "Bạn không có quyền thực hiện thao tác này.",
      status: error.status,
    };
  if (error instanceof Error && error.message === "FORBIDDEN")
    return {
      message: "Bạn không có quyền thực hiện thao tác này.",
      status: 403,
    };
  if (error instanceof RequestError)
    return { message: error.message, status: error.status };
  return {
    message:
      "Không thể hoàn tất yêu cầu. Dữ liệu chưa xác nhận; hãy thử lại với cùng phiên.",
    status: 503,
  };
}
export const orderMessages: Record<string, string> = {
  PAYMENT_CONFIGURATION_REQUIRED: "Chuyển khoản VietQR tạm chưa sẵn sàng. Vui lòng chọn COD hoặc liên hệ cửa hàng.",
  ORDER_NOT_PAYABLE: "Đơn hàng không còn chờ chuyển khoản. Hãy kiểm tra lại trạng thái hoặc liên hệ shop.",
  PRICE_CHANGED: "Số tiền thanh toán đã thay đổi. Hãy kiểm tra lại trước khi đặt đơn.",
  INVALID_VOUCHER: "Mã voucher không khả dụng. Hãy chọn mã khác hoặc gỡ mã.",
  VOUCHER_LOGIN_REQUIRED: "Vui lòng đăng nhập để dùng voucher.",
  VOUCHER_EXPIRED: "Voucher đã hết hạn. Hãy chọn mã khác hoặc gỡ mã.",
  VOUCHER_USED: "Tài khoản của bạn đã dùng voucher này.",
  VOUCHER_MINIMUM: "Tiền hàng chưa đạt giá trị đơn tối thiểu của voucher.",
  VOUCHER_ZERO_TRANSFER: "Đơn hàng 0 ₫ không cần chuyển khoản. Hãy chọn thanh toán khi nhận hàng.",
  TOTAL_LIMIT: "Giá trị đơn hàng vượt giới hạn cho phép.",
  INSUFFICIENT_STOCK: "Số lượng tồn kho không đủ. Giỏ hàng vẫn được giữ.",
  IDEMPOTENCY_PAYLOAD_CHANGED:
    "Phiên này đã được gửi với nội dung khác. Vui lòng tạo phiên thanh toán mới.",
  QUANTITY_RULE: "Số lượng không đúng mức tối thiểu hoặc bước mua.",
  PRODUCT_UNAVAILABLE: "Sản phẩm hiện không thể đặt mua.",
  VARIANT_UNAVAILABLE: "Phiên bản hiện không thể đặt mua.",
  SHIPPING_UNAVAILABLE: "Phương thức vận chuyển không khả dụng.",
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
  ORDER_NOT_CANCELLABLE: "Không thể tự hủy đơn ở trạng thái hiện tại.",
  FEATURE_NOT_ENABLED: "Tính năng này chưa được hỗ trợ.",
  LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION:
    "Đơn cũ cần nhân viên đối soát tồn kho trước khi hủy.",
};
export function rpcError(message: string, code?: string) {
  if (code === "PGRST202")
    return new RequestError(
      "Hệ thống đặt hàng đang được cập nhật. Vui lòng thử lại sau ít phút.",
      503,
    );
  const key = Object.keys(orderMessages).find((k) => message === k);
  return new RequestError(
    key
      ? orderMessages[key]
      : "Không thể xử lý yêu cầu. Vui lòng kiểm tra thông tin và thử lại.",
    key === "VOUCHER_LOGIN_REQUIRED" ? 401 : 409,
    key,
  );
}
