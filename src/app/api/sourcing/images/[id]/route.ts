import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { UUID } from "@/lib/sourcing/model";
import { sourcingIdentity, SOURCING_BUCKET } from "@/lib/sourcing/server";
import {
  privateHeaders,
  publicError,
  rateLimit,
  RequestError,
} from "@/lib/server/security";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!UUID.test(id)) throw new RequestError("Không tìm thấy ảnh.", 404);
    const { guest, user, client } = await sourcingIdentity();
    if (!guest && !user)
      throw new RequestError(
        "Không tìm thấy ảnh hoặc phiên truy cập đã hết hạn.",
        404,
      );
    await rateLimit(request, "sourcing_images", 120, 60, guest?.hash);
    const own = await client.rpc("customer_sourcing_image", {
      p_id: id,
      p_user: user?.id ?? undefined,
      p_session: guest?.hash ?? "",
    });
    if (own.error) throw new RequestError("Chưa thể tải ảnh.", 503);
    let path = own.data;
    if (!path && user) {
      const auth = await createServerSupabase();
      const staff = await auth.rpc("admin_sourcing_image", { p_id: id });
      if (!staff.error) path = staff.data;
    }
    if (!path)
      throw new RequestError(
        "Không tìm thấy ảnh hoặc bạn không có quyền truy cập.",
        404,
      );
    const signed = await client.storage
      .from(SOURCING_BUCKET)
      .createSignedUrl(path, 60);
    if (signed.error || !signed.data)
      throw new RequestError("Chưa thể tải ảnh. Vui lòng thử lại.", 503);
    return NextResponse.redirect(signed.data.signedUrl, {
      status: 307,
      headers: { ...privateHeaders, "Referrer-Policy": "no-referrer" },
    });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
