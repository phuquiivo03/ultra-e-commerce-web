import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { validateSourcing, UUID } from "@/lib/sourcing/model";
import {
  asJson,
  sourcingIdentity,
  sourcingLimits,
  sourcingRpcError,
  SOURCING_BUCKET,
} from "@/lib/sourcing/server";
import {
  checkOrigin,
  digest,
  privateHeaders,
  publicError,
  rateLimit,
  readJson,
  RequestError,
} from "@/lib/server/security";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const body = await readJson(request, 24000);
    // Resume is read-only: concurrent mount effects must never race to replace
    // the guest cookie while an authenticated submission is being finalized.
    const ctx = await sourcingIdentity(body.action === "begin");
    const readOnly = body.action === "resume";
    await rateLimit(
      request,
      readOnly
        ? "sourcing_resume"
        : body.action === "begin"
          ? "sourcing_create"
          : "sourcing_finalize",
      readOnly ? 60 : body.action === "begin" ? 20 : 40,
      readOnly ? 60 : 3600,
      ctx.guest?.hash,
    );
    if (!ctx.guest) {
      if (body.action === "resume")
        return NextResponse.json(
          { requestId: null },
          { headers: privateHeaders },
        );
      throw new RequestError(
        "Phiên gửi không hợp lệ. Vui lòng gửi lại yêu cầu.",
        403,
      );
    }
    const scope = {
      p_session: ctx.guest.hash,
      p_user: ctx.user?.id ?? undefined,
    };
    if (body.action === "resume") {
      if (typeof body.key !== "string" || !UUID.test(body.key))
        throw new RequestError("Phiên gửi không hợp lệ.");
      let query = ctx.client
        .from("sourcing_upload_intents")
        .select("id,request_id,payload,expires_at,cleanup_started_at")
        .eq("idempotency_key", body.key)
        .eq("session_hash", ctx.guest.hash);
      query = ctx.user
        ? query.eq("user_id", ctx.user.id)
        : query.is("user_id", null);
      const result = await query.maybeSingle();
      if (result.error)
        throw new RequestError("Chưa thể khôi phục phiên gửi.", 503);
      const intent = result.data;
      if (!intent || intent.request_id)
        return NextResponse.json(
          { requestId: intent?.request_id ?? null },
          { headers: privateHeaders },
        );
      if (
        intent.cleanup_started_at ||
        new Date(intent.expires_at).getTime() < Date.now()
      )
        return NextResponse.json(
          { requestId: null, expired: true },
          { headers: privateHeaders },
        );
      const images = await ctx.client
        .from("sourcing_request_images")
        .select("id,original_size,width,height")
        .eq("intent_id", intent.id)
        .is("request_id", null)
        .limit(5);
      if (images.error)
        throw new RequestError("Chưa thể khôi phục ảnh tham khảo.", 503);
      return NextResponse.json(
        {
          requestId: null,
          intent: intent.id,
          values: intent.payload,
          images: images.data,
        },
        { headers: privateHeaders },
      );
    }
    if (body.action === "begin") {
      if (
        body.website ||
        typeof body.key !== "string" ||
        !UUID.test(body.key) ||
        !body.values ||
        typeof body.values !== "object" ||
        Array.isArray(body.values)
      )
        throw new RequestError("Nội dung yêu cầu không hợp lệ.");
      const checked = validateSourcing(
        body.values as Record<string, unknown>,
        Number(body.imageCount),
        sourcingLimits().maxQuantity,
      );
      if (!checked.ok)
        return NextResponse.json(
          {
            error: "Vui lòng kiểm tra các trường được đánh dấu.",
            errors: checked.errors,
          },
          { status: 422, headers: privateHeaders },
        );
      const { data, error } = await ctx.client.rpc(
        "begin_sourcing_submission",
        {
          ...scope,
          p_key: body.key,
          p_payload: asJson(checked.data),
          p_hash: digest(JSON.stringify(checked.data)),
        },
      );
      if (error) throw sourcingRpcError(error);
      return NextResponse.json(data, { headers: privateHeaders });
    }
    if (typeof body.intent !== "string" || !UUID.test(body.intent))
      throw new RequestError("Phiên gửi không hợp lệ.");
    if (body.action === "remove_image") {
      if (typeof body.image !== "string" || !UUID.test(body.image))
        throw new RequestError("Ảnh không hợp lệ.");
      const { data, error } = await ctx.client.rpc(
        "remove_staged_sourcing_image",
        { ...scope, p_intent: body.intent, p_image: body.image },
      );
      if (error) throw sourcingRpcError(error);
      // A failed Storage delete is recoverable by the orphan-cleanup worker.
      if (data) await ctx.client.storage.from(SOURCING_BUCKET).remove([data]);
      return NextResponse.json({ ok: true }, { headers: privateHeaders });
    }
    if (
      body.action !== "finalize" ||
      typeof body.hash !== "string" ||
      !/^[a-f0-9]{64}$/.test(body.hash) ||
      !Array.isArray(body.images) ||
      body.images.length > 5 ||
      body.images.some((id) => typeof id !== "string" || !UUID.test(id))
    )
      throw new RequestError("Nội dung gửi không hợp lệ.");
    const { data, error } = await ctx.client.rpc(
      "finalize_sourcing_submission",
      {
        ...scope,
        p_intent: body.intent,
        p_hash: body.hash,
        p_images: body.images,
      },
    );
    if (error) throw sourcingRpcError(error);
    revalidatePath("/account/sourcing");
    revalidatePath("/admin/sourcing");
    return NextResponse.json({ requestId: data }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
