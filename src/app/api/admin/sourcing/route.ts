import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { parseSourcingFilters, UUID } from "@/lib/sourcing/model";
import {
  asJson,
  sourcingAdminContext,
  sourcingAdminDetail,
  sourcingAdminList,
  sourcingRpcError,
} from "@/lib/sourcing/server";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  readJson,
  RequestError,
} from "@/lib/server/security";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const ctx = await sourcingAdminContext(),
      body = await readJson(request, 12000);
    if (body.action === "count") {
      const result = await ctx.client.rpc("sourcing_new_count");
      if (result.error) throw sourcingRpcError(result.error);
      return NextResponse.json(
        { newCount: result.data },
        { headers: privateHeaders },
      );
    }
    if (body.action === "list") {
      if (
        typeof body.search !== "string" ||
        body.search.length > 160 ||
        !body.filters ||
        typeof body.filters !== "object" ||
        Array.isArray(body.filters)
      )
        throw new RequestError("Bộ lọc không hợp lệ.");
      const [list, images] = await Promise.all([
        sourcingAdminList(
          ctx,
          parseSourcingFilters(body.filters as Record<string, unknown>),
          body.search.trim(),
        ),
        ctx.client.rpc("has_permission", { p_permission: "sourcing.images.read" }),
      ]);
      if (images.error) throw new Error("Không thể kiểm tra quyền xem ảnh yêu cầu.");
      return NextResponse.json(
        { ...list, canReadImages: images.data === true },
        { headers: privateHeaders },
      );
    }
    if (typeof body.id !== "string" || !UUID.test(body.id))
      throw new RequestError("Mã yêu cầu không hợp lệ.");
    if (body.action === "detail") {
      if (
        !Number.isInteger(body.offset) ||
        Number(body.offset) < 0 ||
        Number(body.offset) > 100000
      )
        throw new RequestError("Trang lịch sử không hợp lệ.");
      return NextResponse.json(
        await sourcingAdminDetail(ctx, body.id, Number(body.offset)),
        { headers: privateHeaders },
      );
    }
    if (
      !["assign", "status", "note", "consultation"].includes(
        String(body.action),
      ) ||
      !Number.isSafeInteger(body.version) ||
      Number(body.version) < 0 ||
      typeof body.operation !== "string" ||
      !UUID.test(body.operation) ||
      !body.payload ||
      typeof body.payload !== "object" ||
      Array.isArray(body.payload)
    )
      throw new RequestError("Thao tác không hợp lệ.");
    const result = await ctx.client.rpc("admin_mutate_sourcing", {
      p_id: body.id,
      p_version: Number(body.version),
      p_action: String(body.action),
      p_payload: asJson(body.payload),
      p_operation: body.operation,
    });
    if (result.error) throw sourcingRpcError(result.error);
    revalidatePath("/admin/sourcing", "layout");
    revalidatePath("/account/sourcing");
    revalidatePath(`/sourcing/requests/${body.id}`);
    return NextResponse.json(await sourcingAdminDetail(ctx, body.id), {
      headers: privateHeaders,
    });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
