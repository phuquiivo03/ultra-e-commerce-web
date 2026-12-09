import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { UUID } from "@/lib/sourcing/model";
import {
  readImageBytes,
  processSourcingImage,
} from "@/lib/sourcing/image-processing";
import {
  asJson,
  sourcingIdentity,
  sourcingLimits,
  sourcingRpcError,
  SOURCING_BUCKET,
} from "@/lib/sourcing/server";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  rateLimit,
  RequestError,
} from "@/lib/server/security";
export const runtime = "nodejs";
export async function PUT(request: Request) {
  let orphan: string | null = null;
  let ctx: Awaited<ReturnType<typeof sourcingIdentity>> | null = null;
  try {
    ctx = await sourcingIdentity();
    checkOrigin(request, { requireJson: false });
    if (!ctx.guest) throw new RequestError("Phiên tải ảnh không hợp lệ.", 403);
    await rateLimit(request, "sourcing_upload", 60, 3600, ctx.guest.hash);
    const intent = request.headers.get("x-sourcing-intent") ?? "",
      image = request.headers.get("x-sourcing-image") ?? "";
    if (!UUID.test(intent) || !UUID.test(image))
      throw new RequestError("Phiên tải ảnh không hợp lệ.");
    const scope = {
      p_intent: intent,
      p_session: ctx.guest.hash,
      p_user: ctx.user?.id ?? undefined,
    };
    const access = await ctx.client.rpc("sourcing_upload_context", scope);
    if (access.error) throw sourcingRpcError(access.error);
    if (!access.data)
      throw new RequestError(
        "Phiên tải ảnh đã hết hạn hoặc không thuộc về bạn.",
        403,
      );
    const bytes = await readImageBytes(request),
      processed = await processSourcingImage(
        bytes,
        request.headers.get("content-type") ?? "",
      );
    const path = `${intent}/${randomUUID()}.webp`;
    const upload = await ctx.client.storage
      .from(SOURCING_BUCKET)
      .upload(path, processed.bytes, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: "0",
      });
    if (upload.error)
      throw new RequestError("Chưa tải được ảnh. Hãy thử lại ảnh này.", 502);
    orphan = path;
    let filename = "Ảnh tham khảo";
    try {
      filename =
        decodeURIComponent(request.headers.get("x-file-name") ?? "")
          .replace(/[\p{Cc}\p{Cf}\\/]/gu, "")
          .slice(0, 180) || filename;
    } catch {
      /* retain safe fallback */
    }
    const result = await ctx.client.rpc("stage_sourcing_image", {
      ...scope,
      p_image: image,
      p_max_bytes: sourcingLimits().maxTotalBytes,
      p_meta: asJson({
        storage_path: path,
        original_filename: filename,
        file_size: processed.bytes.length,
        original_size: bytes.length,
        width: processed.width,
        height: processed.height,
      }),
    });
    if (result.error) throw sourcingRpcError(result.error);
    const staged = result.data as { id: string; path: string };
    if (staged.path !== path)
      await ctx.client.storage.from(SOURCING_BUCKET).remove([path]);
    orphan = null;
    return NextResponse.json({ id: staged.id }, { headers: privateHeaders });
  } catch (error) {
    if (orphan && ctx)
      await ctx.client.storage
        .from(SOURCING_BUCKET)
        .remove([orphan])
        .catch(() => {});
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
