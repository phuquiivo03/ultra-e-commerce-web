import { queryOptions } from "@tanstack/react-query";
import {
  blogSearch,
  type BlogArticle,
  type BlogFilters,
  type BlogList,
} from "./model";

export class BlogRequestError extends Error {
  constructor(public readonly status: number) {
    super(
      status === 404
        ? "Không tìm thấy bài viết."
        : "Không thể tải bài viết. Vui lòng thử lại.",
    );
  }
}

async function readBlog<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new BlogRequestError(response.status);
  return response.json();
}

const cacheOptions = {
  staleTime: 2 * 60 * 1000,
  gcTime: 15 * 60 * 1000,
  retry: (failures: number, error: Error) =>
    failures < 1 &&
    (!(error instanceof BlogRequestError) || error.status >= 500),
};

export function blogListOptions(filters: BlogFilters) {
  return queryOptions({
    ...cacheOptions,
    queryKey: ["blog", "list", filters.type, filters.page],
    queryFn: ({ signal }) =>
      readBlog<BlogList>(`/api/blog${blogSearch(filters)}`, signal),
  });
}

export function blogArticleOptions(slug: string) {
  return queryOptions({
    ...cacheOptions,
    queryKey: ["blog", "article", slug],
    queryFn: ({ signal }) =>
      readBlog<BlogArticle>(`/api/blog/${encodeURIComponent(slug)}`, signal),
  });
}
