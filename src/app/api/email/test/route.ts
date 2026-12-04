import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { sendEmail, EmailDeliveryError } from "@/lib/email/send-email";
import {
  isLoopbackOrigin,
  sameLoopbackOrigin,
} from "@/lib/server/runtime-policy";
import { readJson, RequestError, privateHeaders } from "@/lib/server/security";

export const maxDuration = 30;

const deliveryErrors: Record<string, string> = {
  missing_api_key: "Chưa cấu hình RESEND_API_KEY trong .env.local.",
  missing_from_address: "Chưa cấu hình địa chỉ gửi RESEND_FROM_EMAIL.",
  invalid_recipient: "Vui lòng nhập một địa chỉ email hợp lệ.",
  invalid_api_key: "RESEND_API_KEY không hợp lệ. Hãy kiểm tra lại cấu hình.",
  restricted_api_key: "API key hiện tại không có quyền gửi email này.",
  invalid_from_address:
    "Địa chỉ gửi không hợp lệ. Hãy kiểm tra RESEND_FROM_EMAIL.",
  validation_error:
    "Resend từ chối yêu cầu. Hãy kiểm tra domain gửi đã xác minh; onboarding@resend.dev chỉ gửi tới email của tài khoản Resend.",
  rate_limit_exceeded: "Đã vượt giới hạn gửi của Resend. Vui lòng thử lại sau.",
};

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  // This manual test endpoint is available only on a local development server.
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL === "1" ||
    !isLoopbackOrigin(origin)
  )
    return NextResponse.json(
      { error: "Không tìm thấy trang." },
      { status: 404, headers: privateHeaders },
    );

  try {
    const incoming = request.headers.get("origin");
    if (!incoming || !sameLoopbackOrigin(incoming, origin))
      throw new RequestError("Nguồn yêu cầu không hợp lệ.", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      throw new RequestError("Yêu cầu JSON là bắt buộc.", 415);

    const body = await readJson(request, 1024);
    if (typeof body.email !== "string")
      throw new RequestError("Vui lòng nhập một địa chỉ email hợp lệ.");

    const result = await sendEmail({
      to: body.email.trim(),
      subject: "Mạch Mở — Email thử nghiệm",
      html: "<h1>Gửi email thành công</h1><p>Đây là email thử nghiệm từ Mạch Mở. Bạn đã kiểm tra thành công tính năng gửi mail.</p>",
      text: "Đây là email thử nghiệm từ Mạch Mở. Bạn đã kiểm tra thành công tính năng gửi mail.",
      idempotencyKey: `test-email/${randomUUID()}`,
      tags: [{ name: "category", value: "test_email" }],
    });
    return NextResponse.json({ id: result.id }, { headers: privateHeaders });
  } catch (error) {
  console.log(error.message);
    const status =
      error instanceof RequestError
        ? error.status
        : error instanceof EmailDeliveryError &&
            error.code === "invalid_recipient"
          ? 400
          : 502;
    const message =
      error instanceof RequestError
        ? error.message
        : error instanceof EmailDeliveryError
          ? (deliveryErrors[error.code] ??
            "Chưa gửi được email. Vui lòng kiểm tra cấu hình Resend và thử lại.")
          : "Chưa gửi được email. Vui lòng thử lại.";
    return NextResponse.json(
      { error: message },
      { status, headers: privateHeaders },
    );
  }
}
