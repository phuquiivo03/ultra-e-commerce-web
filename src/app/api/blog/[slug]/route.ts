import { getBlogArticle } from "@/lib/blog/queries";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const article = await getBlogArticle((await params).slug);
    return article
      ? Response.json(article)
      : Response.json({ error: "Không tìm thấy bài viết." }, { status: 404 });
  } catch (error) {
    console.error("Public blog article failed", error);
    return Response.json({ error: "Không thể tải bài viết." }, { status: 503 });
  }
}
