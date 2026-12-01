import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  orderAccess,
  readJson,
  privateHeaders,
  publicError,
  RequestError,
} from "@/lib/server/security";
export async function POST(request: Request) {
  try {
    const { user } = await orderAccess(request, "review-submit");
    if (!user) throw new RequestError("Vui lòng đăng nhập.", 401);
    const body = await readJson(request, 5000);
    if (
      typeof body.productId !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(body.productId) ||
      !Number.isInteger(body.rating) ||
      Number(body.rating) < 1 ||
      Number(body.rating) > 5 ||
      typeof body.comment !== "string" ||
      body.comment.length > 2000
    )
      throw new RequestError("Đánh giá không hợp lệ.");
    const { error } = await (
      await createServerSupabase()
    )
      .from("reviews")
      .insert({
        user_id: user.id,
        product_id: body.productId,
        rating: Number(body.rating),
        comment: body.comment,
      });
    if (error) throw error;
    return NextResponse.json({ pending: true }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
