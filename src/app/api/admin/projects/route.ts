import { saveArticle } from "@/lib/admin/save-article";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return saveArticle(request, false, "projects");
}

export async function PATCH(request: Request) {
  return saveArticle(request, true, "projects");
}
