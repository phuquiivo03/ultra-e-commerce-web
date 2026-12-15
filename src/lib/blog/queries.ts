import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { renderArticleHtml } from "@/lib/articles/content";
import { isArticleLink, type ArticleType } from "@/lib/articles/model";
import { createPublicSupabase } from "@/lib/supabase/server";
import { fixtureMode, publicSupabaseEnv } from "@/lib/supabase/env";
import {
  blogCacheTag,
  isBlogSlug,
  type BlogArticle,
  type BlogFilters,
  type BlogList,
  type BlogSummary,
} from "./model";

const summaryFields =
  "id, slug, title, type, excerpt, cover_url, published_at, created_at";
const pageSize = 9;
const cacheOptions = { revalidate: 60, tags: [blogCacheTag] };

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
    type: row.type as ArticleType,
    excerpt: row.excerpt,
    coverUrl:
      cover && !cover.startsWith("#") && isArticleLink(cover) ? cover : null,
    publishedAt: row.published_at ?? row.created_at,
  };
}

async function fetchBlogList({ type, page }: BlogFilters): Promise<BlogList> {
  const offset = (page - 1) * pageSize;
  const query = createPublicSupabase()
    .from("articles")
    .select(summaryFields)
    .eq("is_published", true);
  if (type) query.eq("type", type);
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

async function fetchBlogArticle(slug: string): Promise<BlogArticle | null> {
  const { data, error } = await createPublicSupabase()
    .from("articles")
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

export async function getBlogList(filters: BlogFilters): Promise<BlogList> {
  return fixtureMode()
    ? { articles: [], hasNext: false }
    : unstable_cache(
        fetchBlogList,
        ["blog-list", publicSupabaseEnv().url],
        cacheOptions,
      )(filters);
}

export const getBlogArticle = cache(async (slug: string) => {
  return fixtureMode() || !isBlogSlug(slug)
    ? null
    : unstable_cache(
        fetchBlogArticle,
        ["blog-article", publicSupabaseEnv().url],
        cacheOptions,
      )(slug);
});
