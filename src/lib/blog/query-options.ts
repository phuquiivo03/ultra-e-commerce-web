import { queryOptions } from "@tanstack/react-query";
import {
  articleCollections,
  blogSearch,
  type ArticleCollection,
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

export function blogListOptions(
  filters: BlogFilters,
  collection: ArticleCollection = "articles",
) {
  const { publicPath } = articleCollections[collection];
  return queryOptions({
    ...cacheOptions,
    queryKey: [publicPath.slice(1), "list", filters.type, filters.page],
    queryFn: ({ signal }) =>
      readBlog<BlogList>(`/api${publicPath}${blogSearch(filters)}`, signal),
  });
}

export function blogArticleOptions(
  slug: string,
  collection: ArticleCollection = "articles",
) {
  const { publicPath } = articleCollections[collection];
  return queryOptions({
    ...cacheOptions,
    queryKey: [publicPath.slice(1), "article", slug],
    queryFn: ({ signal }) =>
      readBlog<BlogArticle>(
        `/api${publicPath}/${encodeURIComponent(slug)}`,
        signal,
      ),
  });
}
