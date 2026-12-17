import { articleTypes } from "@/lib/articles/model";
import { projectCategoryGroups, projectCategoryLabels } from "@/data/projects";

export const blogCacheTag = "public-blog";

export type ArticleCollection = "articles" | "projects";

export const articleCollections = {
  articles: {
    publicPath: "/blog",
    adminPath: "/admin/articles",
    cacheTag: blogCacheTag,
    title: "Bài viết",
    item: "bài viết",
    description: "Dự án điện tử, đánh giá linh kiện và tin tức từ VOLT Store.",
    labels: articleTypes as Readonly<Record<string, string>>,
  },
  projects: {
    publicPath: "/projects",
    adminPath: "/admin/projects",
    cacheTag: "public-projects",
    title: "Đề tài theo đồ án",
    item: "đề tài",
    description:
      "Ý tưởng và hướng dẫn thực hiện đồ án điện tử viễn thông, điều khiển và tự động hoá.",
    labels: projectCategoryLabels,
  },
} as const;

export type BlogFilters = { type: string | null; page: number };

export function parseBlogFilters(
  type: unknown,
  page: unknown,
  collection: ArticleCollection = "articles",
): BlogFilters {
  const category = Array.isArray(type) ? type[0] : type;
  const pageNumber = Array.isArray(page) ? page[0] : page;
  return {
    type:
      typeof category === "string" &&
      (Object.hasOwn(articleCollections[collection].labels, category) ||
        (collection === "projects" &&
          projectCategoryGroups.some(({ id }) => id === category)))
        ? category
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

export function blogArticlePath(
  slug: string,
  collection: ArticleCollection = "articles",
) {
  return `${articleCollections[collection].publicPath}/${encodeURIComponent(slug)}`;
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
  type: string;
  excerpt: string | null;
  coverUrl: string | null;
  publishedAt: string;
};

export type BlogList = { articles: BlogSummary[]; hasNext: boolean };

export type BlogArticle = BlogSummary & { html: string };
