import { invalidatePublicCatalog } from "@/lib/catalog/cache";
import { NextResponse } from "next/server";
import { requireAdminAccess, requirePermission } from "@/lib/auth/authorization";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import {
  checkOrigin,
  readJson,
  privateHeaders,
  publicError,
  RequestError,
  rateLimit,
} from "@/lib/server/security";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await requireAdminAccess();
    const { user, client } = await requirePermission("products.publish");
    await rateLimit(request, "admin-publish", 20, 60, user.id);
    const body = await readJson(request, 2048);
    if (
      typeof body.productId !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(body.productId)
    )
      throw new RequestError("Sản phẩm không hợp lệ.");
    // The user's session reaches SQL, which independently checks live permissions
    // in the same transaction as the mutation. No privileged client writes here.
    const result = await client.rpc("publish_product", { p_product_id: body.productId });
    if (result.error?.code === "42501")
      throw new RequestError("Bạn không có quyền thực hiện thao tác này.", 403);
    if (result.error?.code === "P0002")
      throw new RequestError("Không tìm thấy sản phẩm.", 404);
    if (result.error)
      throw new RequestError(
        "Chưa thỏa điều kiện xuất bản. Kiểm tra danh mục, phiên bản mặc định, thông số và bằng chứng nguồn hàng.",
        409,
      );
    invalidatePublicCatalog();
    const privileged = createPrivilegedSupabase();
    await privileged.from("admin_audit_logs").insert({
      actor_id: user.id,
      action: "product.published",
      entity_type: "product",
      entity_id: body.productId,
      after_data: { status: "active" },
    });
    return NextResponse.json({ published: true }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
