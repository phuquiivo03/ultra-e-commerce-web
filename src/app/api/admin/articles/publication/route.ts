import { changeArticlePublication } from "@/lib/admin/article-publication";

export async function PATCH(request: Request) {
  return changeArticlePublication(request, "articles");
}
