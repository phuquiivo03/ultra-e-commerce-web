import { readBlogArticle } from "@/lib/blog/responses";

export function GET(
  _request: Request,
  { params }: RouteContext<"/api/projects/[slug]">,
) {
  return readBlogArticle(params, "projects");
}
