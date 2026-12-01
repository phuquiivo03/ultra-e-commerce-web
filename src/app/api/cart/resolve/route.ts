import { NextResponse } from "next/server";
import { resolveVariants } from "@/lib/catalog/queries";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 12000)
      return NextResponse.json({ error: "Yêu cầu quá lớn" }, { status: 413 });
    const body = await request.text();
    if (body.length > 12000)
      return NextResponse.json({ error: "Yêu cầu quá lớn" }, { status: 413 });
    const input = JSON.parse(body);
    if (
      !Array.isArray(input.ids) ||
      input.ids.length > 100 ||
      input.ids.some((id: unknown) => typeof id !== "string")
    )
      return NextResponse.json(
        { error: "Tham chiếu không hợp lệ" },
        { status: 400 },
      );
    return NextResponse.json(
      { products: await resolveVariants([...new Set<string>(input.ids)]) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Không thể tải giỏ hàng. Vui lòng thử lại." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
