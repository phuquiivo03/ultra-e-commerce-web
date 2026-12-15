import type { NextRequest } from "next/server";
import { parseBlogFilters } from "@/lib/blog/model";
import { getBlogList } from "@/lib/blog/queries";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    return Response.json(
      await getBlogList(
        parseBlogFilters(params.get("type"), params.get("page")),
      ),
    );
  } catch (error) {
    console.error("Public blog list failed", error);
    return Response.json(
      { error: "Không thể tải danh sách bài viết." },
      { status: 503 },
    );
  }
}
