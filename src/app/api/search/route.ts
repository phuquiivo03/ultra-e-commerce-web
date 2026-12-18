import { NextResponse } from "next/server";
import { getCatalogByIds, searchPublicCatalog } from "@/lib/catalog/queries";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (q.length < 2 || q.length > 160)
    return NextResponse.json(
      { error: "Từ khóa cần từ 2 đến 160 ký tự." },
      { status: 400, headers },
    );
  try {
    const result = await searchPublicCatalog({
      p_query: q,
      p_page_size: 5,
      p_page: 1,
      p_sort: "relevance",
    });
    const products = await getCatalogByIds(
      result.ids,
    );
    return NextResponse.json(
      {
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          image: p.image,
          href: p.detailHref ?? `/products?q=${encodeURIComponent(p.name)}`,
        })),
      },
      { headers },
    );
  } catch {
    return NextResponse.json(
      { error: "Không thể tải gợi ý tìm kiếm." },
      { status: 503, headers },
    );
  }
}
