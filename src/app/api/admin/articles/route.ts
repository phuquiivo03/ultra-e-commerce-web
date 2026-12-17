import { saveArticle } from "@/lib/admin/save-article";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return saveArticle(request, false, "articles");
}

export async function PATCH(request: Request) {
  return saveArticle(request, true, "articles");
}
