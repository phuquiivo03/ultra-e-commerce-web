import type { NextRequest } from "next/server";
import { readBlogList } from "@/lib/blog/responses";

export function GET(request: NextRequest) {
  return readBlogList(request, "projects");
}
