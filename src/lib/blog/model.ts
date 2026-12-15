import { articleTypes, type ArticleType } from "@/lib/articles/model";

export const blogCacheTag = "public-blog";

export type BlogFilters = { type: ArticleType | null; page: number };

export function parseBlogFilters(type: unknown, page: unknown): BlogFilters {
  const category = Array.isArray(type) ? type[0] : type;
  const pageNumber = Array.isArray(page) ? page[0] : page;
  return {
    type:
      typeof category === "string" && Object.hasOwn(articleTypes, category)
        ? (category as ArticleType)
        : null,
    page:
      typeof pageNumber === "string" && /^[1-9]\d{0,4}$/.test(pageNumber)
        ? Number(pageNumber)
        : 1,
  };
}

export function blogSearch({ type, page }: BlogFilters) {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (page > 1) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}

export function blogArticlePath(slug: string) {
  return `/blog/${encodeURIComponent(slug)}`;
}

export function isBlogSlug(slug: string) {
  return (
    !!slug &&
    slug.length <= 200 &&
    slug !== "." &&
    slug !== ".." &&
    !/[\/\\\p{Cc}]/u.test(slug)
  );
}

export type BlogSummary = {
  id: string;
  title: string;
  slug: string;
  type: ArticleType;
  excerpt: string | null;
  coverUrl: string | null;
  publishedAt: string;
};

export type BlogList = { articles: BlogSummary[]; hasNext: boolean };

export type BlogArticle = BlogSummary & { html: string };
