import { NextResponse } from "next/server";
import { requireAdmin, createPrivilegedSupabase } from "@/lib/supabase/server";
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
    const user = await requireAdmin();
    await rateLimit(request, "admin-publish", 20, 60, user.id);
    const body = await readJson(request, 2048);
    if (
      typeof body.productId !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(body.productId)
    )
      throw new RequestError("Sản phẩm không hợp lệ.");
    const client = createPrivilegedSupabase();
    const { data: product, error } = await client
      .from("products")
      .select("id,data_verified")
      .eq("id", body.productId)
      .single();
    if (error || !product)
      throw new RequestError("Không tìm thấy sản phẩm.", 404);
    if (!product.data_verified)
      throw new RequestError(
        "Cần xác minh dữ liệu và nguồn hàng trước khi xuất bản.",
        409,
      );
    const result = await client
      .from("products")
      .update({ status: "active" })
      .eq("id", product.id);
    if (result.error)
      throw new RequestError(
        "Chưa thỏa điều kiện xuất bản. Kiểm tra danh mục, phiên bản mặc định, thông số và bằng chứng nguồn hàng.",
        409,
      );
    return NextResponse.json({ published: true }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
