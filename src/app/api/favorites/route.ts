import { getCatalogByIds } from "@/lib/catalog/queries";
import { NextResponse } from "next/server";
import { createServerSupabase, verifiedIdentity } from "@/lib/supabase/server";
import {
  checkOrigin,
  readJson,
  privateHeaders,
  publicError,
  RequestError,
} from "@/lib/server/security";
export async function GET() {
  try {
    const user = await verifiedIdentity();
    if (!user) throw new RequestError("Vui lòng đăng nhập.", 401);
    const { data, error } = await (
      await createServerSupabase()
    )
      .from("favorites")
      .select("product_id")
      .eq("user_id", user.id)
      .limit(100);
    if (error) throw error;
    return NextResponse.json(
      { products: await getCatalogByIds(data.map((r) => r.product_id)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await verifiedIdentity();
    if (!user)
      throw new RequestError("Vui lòng đăng nhập để lưu yêu thích.", 401);
    const body = await readJson(request, 1024);
    if (
      typeof body.productId !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(body.productId)
    )
      throw new RequestError("Sản phẩm không hợp lệ.");
    const client = await createServerSupabase();
    const { error } =
      body.remove === true
        ? await client
            .from("favorites")
            .delete()
            .eq("user_id", user.id)
            .eq("product_id", body.productId)
        : await client
            .from("favorites")
            .upsert(
              { user_id: user.id, product_id: body.productId },
              { onConflict: "user_id,product_id", ignoreDuplicates: true },
            );
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
