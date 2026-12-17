import { readBlogArticle } from "@/lib/blog/responses";

export function GET(
  _request: Request,
  { params }: RouteContext<"/api/blog/[slug]">,
) {
  return readBlogArticle(params, "articles");
}
