import { NextResponse } from "next/server";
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
    const { id } = await context.params,
      intent = new URL(request.url).searchParams.get("intent") ?? "";
    if (!UUID.test(id) || !UUID.test(intent))
      throw new RequestError("Không tìm thấy ảnh.", 404);
    const { guest, user, client } = await sourcingIdentity();
    if (!guest) throw new RequestError("Không tìm thấy ảnh.", 404);
    await rateLimit(request, "sourcing_images", 120, 60, guest.hash);
    const access = await client.rpc("sourcing_upload_context", {
      p_intent: intent,
      p_session: guest.hash,
      p_user: user?.id ?? undefined,
    });
    if (access.error || !access.data)
      throw new RequestError("Không tìm thấy ảnh hoặc phiên đã hết hạn.", 404);
    const image = await client
      .from("sourcing_request_images")
      .select("storage_path")
      .eq("id", id)
      .eq("intent_id", intent)
      .is("request_id", null)
      .maybeSingle();
    if (image.error || !image.data)
      throw new RequestError("Không tìm thấy ảnh.", 404);
    const signed = await client.storage
      .from(SOURCING_BUCKET)
      .createSignedUrl(image.data.storage_path, 60);
    if (signed.error || !signed.data)
      throw new RequestError("Chưa thể tải ảnh.", 503);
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
