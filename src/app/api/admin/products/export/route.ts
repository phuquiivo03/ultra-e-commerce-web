import { writeProductSheet } from "@/lib/admin/product-sheets";
import { requirePermission } from "@/lib/auth/authorization";
import { checkOrigin, privateHeaders, publicError, rateLimit, RequestError } from "@/lib/server/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { client, user } = await requirePermission("products.export");
    await rateLimit(request, "admin-product-export", 5, 60, user.id);
    const { data, error } = await client.rpc("admin_product_export");
    if (error?.code === "42501") {
      throw new RequestError("Bạn không có quyền xuất sản phẩm.", 403);
    }
    if (error?.message === "PRODUCT_EXPORT_LIMIT") {
      throw new RequestError("Danh sách vượt quá 10.000 dòng cho một lần xuất.", 413);
    }
    if (error) throw new RequestError("Chưa thể đọc dữ liệu sản phẩm để xuất.", 503);
    const rows = data as (string | number | null)[][];
    const url = await writeProductSheet(rows);
    return Response.json({ url, rowCount: rows.length }, { headers: privateHeaders });
  } catch (error) {
    const result = publicError(error);
    return Response.json(
      { error: result.message },
      { status: result.status, headers: privateHeaders },
    );
  }
}
