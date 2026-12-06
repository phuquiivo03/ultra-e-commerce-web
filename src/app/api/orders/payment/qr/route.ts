import { NextResponse } from "next/server";
import {
  orderAccess,
  readJson,
  digest,
  privateHeaders,
  publicError,
  rpcError,
  RequestError,
} from "@/lib/server/security";
import { paymentQrImage } from "@/lib/server/vietqr-image";
import { validPaymentBank } from "@/lib/payments/vietqr";
import type { OrderSummary } from "@/lib/checkout-client";

export async function POST(request: Request) {
  try {
    const { user, guest, client } = await orderAccess(
      request,
      "order-payment-qr",
    );
    const body = await readJson(request, 2048);
    if (typeof body.code !== "string" || !/^MM-[A-F0-9]{32}$/.test(body.code))
      throw new RequestError(
        "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
        404,
      );
    const proof =
      typeof body.proof === "string" && /^[A-Za-z0-9_-]{43}$/.test(body.proof)
        ? digest(body.proof)
        : null;
    const { data, error } = await client.rpc("get_order", {
      p_code: body.code,
      p_actor_user: (user?.id ?? null) as unknown as string,
      p_session_hash: (guest?.hash ?? null) as unknown as string,
      p_proof_hash: proof as unknown as string,
    });
    if (error) throw rpcError(error.message);
    if (!data)
      throw new RequestError(
        "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
        404,
      );
    const order = data as unknown as OrderSummary;
    if (
      order.paymentMethod !== "bank_transfer" ||
      order.paymentStatus !== "pending" ||
      order.status !== "new"
    )
      throw new RequestError("Đơn hàng không còn chờ chuyển khoản.", 409);
    if (!validPaymentBank(order.paymentBank) || !order.paymentReference)
      throw new RequestError(
        "Đơn hàng chưa có thông tin chuyển khoản đã xác minh. Vui lòng liên hệ cửa hàng.",
        409,
      );
    let png: Buffer;
    try {
      png = await paymentQrImage(
        order.paymentBank,
        order.total,
        order.paymentReference,
      );
    } catch {
      throw new RequestError(
        "Chưa thể tải mã QR. Bạn vẫn có thể sao chép thông tin để chuyển khoản thủ công.",
        502,
      );
    }
    return new Response(new Uint8Array(png), {
      headers: {
        ...privateHeaders,
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="VietQR-${order.paymentReference}.png"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
