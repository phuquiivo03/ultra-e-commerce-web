import { timingSafeEqual } from "node:crypto";
import { processOrderEmails } from "@/lib/server/order-email-worker";
import { privateHeaders } from "@/lib/server/security";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  const secret = process.env.MACHMO_ORDER_EMAIL_CRON_SECRET;
  const supplied = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (
    !secret ||
    secret.length < 32 ||
    Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  )
    return Response.json(
      { error: "Không có quyền truy cập." },
      { status: 401, headers: privateHeaders },
    );
  try {
    return Response.json(await processOrderEmails(), {
      headers: privateHeaders,
    });
  } catch {
    return Response.json(
      { error: "Chưa thể xử lý email." },
      { status: 503, headers: privateHeaders },
    );
  }
}
