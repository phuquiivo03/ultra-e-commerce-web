import "server-only";
import { projectCategoryGroups } from "@/data/projects";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { renderArticleHtml } from "@/lib/articles/content";
import { isArticleLink } from "@/lib/articles/model";
import { createPublicSupabase } from "@/lib/supabase/server";
import { fixtureMode, publicSupabaseEnv } from "@/lib/supabase/env";
import {
  articleCollections,
  type ArticleCollection,
  isBlogSlug,
  type BlogArticle,
  type BlogFilters,
  type BlogList,
  type BlogSummary,
} from "./model";

const summaryFields =
  "id, slug, title, type, excerpt, cover_url, published_at, created_at";
const pageSize = 9;
function cacheOptions(collection: ArticleCollection) {
  return { revalidate: 60, tags: [articleCollections[collection].cacheTag] };
}

function summary(row: {
  id: string;
  slug: string;
  title: string;
  type: string;
  excerpt: string | null;
  cover_url: string | null;
  published_at: string | null;
  created_at: string;
}): BlogSummary {
  const cover = row.cover_url;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    type: row.type,
    excerpt: row.excerpt,
    coverUrl:
      cover && !cover.startsWith("#") && isArticleLink(cover) ? cover : null,
    publishedAt: row.published_at ?? row.created_at,
  };
}

async function fetchBlogList(
  { type, page }: BlogFilters,
  collection: ArticleCollection,
): Promise<BlogList> {
  const offset = (page - 1) * pageSize;
  const query = createPublicSupabase()
    .from(collection)
    .select(summaryFields)
    .eq("is_published", true);
  const group =
    collection === "projects"
      ? projectCategoryGroups.find(({ id }) => id === type)
      : undefined;
  if (group)
    query.in(
      "type",
      group.types.map(({ id }) => id),
    );
  else if (type) query.eq("type", type);
  const { data, error } = await query
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize);
  if (error)
    throw new Error("Không thể tải danh sách bài viết.", { cause: error });
  return {
    articles: data.slice(0, pageSize).map(summary),
    hasNext: data.length > pageSize,
  };
}

async function fetchBlogArticle(
  slug: string,
  collection: ArticleCollection,
): Promise<BlogArticle | null> {
  const { data, error } = await createPublicSupabase()
    .from(collection)
    .select(`${summaryFields}, content, content_html`)
    .eq("is_published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("Không thể tải bài viết.", { cause: error });
  return data
    ? {
        ...summary(data),
        html: renderArticleHtml(data.content_html, data.content),
      }
    : null;
}

export async function getBlogList(
  filters: BlogFilters,
  collection: ArticleCollection = "articles",
): Promise<BlogList> {
  return fixtureMode()
    ? { articles: [], hasNext: false }
    : unstable_cache(
        fetchBlogList,
        ["blog-list", publicSupabaseEnv().url],
        cacheOptions(collection),
      )(filters, collection);
}

export const getBlogArticle = cache(
  async (slug: string, collection: ArticleCollection = "articles") => {
    return fixtureMode() || !isBlogSlug(slug)
      ? null
      : unstable_cache(
          fetchBlogArticle,
          ["blog-article", publicSupabaseEnv().url],
          cacheOptions(collection),
        )(slug, collection);
  },
);
