"use client";

import { type MouseEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen } from "lucide-react";
import { articleTypes, type ArticleType } from "@/lib/articles/model";
import {
  blogArticlePath,
  blogSearch,
  parseBlogFilters,
  type BlogFilters,
  type BlogSummary,
} from "@/lib/blog/model";
import { blogListOptions } from "@/lib/blog/query-options";
import { BlogCover } from "./blog-cover";
import { BlogMeta } from "./blog-meta";
import styles from "./blog.module.css";

const categories = Object.entries(articleTypes) as [ArticleType, string][];

function BlogPageLink({
  filters,
  label,
  current,
  paginate = false,
}: {
  filters: BlogFilters;
  label: string;
  current?: boolean;
  paginate?: boolean;
}) {
  const href = `/blog${blogSearch(filters)}`;
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (href === window.location.pathname + window.location.search) return;
    window.history.pushState(null, "", href);
    if (paginate) {
      const list = document.getElementById("blog-articles");
      list?.focus({ preventScroll: true });
      list?.scrollIntoView();
    }
  }
  return (
    <a
      href={href}
      aria-current={current ? "page" : undefined}
      onClick={navigate}
    >
      {paginate && label === "Trang trước" ? (
        <ArrowLeft size={16} aria-hidden="true" />
      ) : null}
      {label}
      {paginate && label === "Trang sau" ? (
        <ArrowRight size={16} aria-hidden="true" />
      ) : null}
    </a>
  );
}

function ArticleCard({
  article,
  featured = false,
}: {
  article: BlogSummary;
  featured?: boolean;
}) {
  return (
    <article className={featured ? styles.featured : styles.card}>
      <Link
        href={blogArticlePath(article.slug)}
        prefetch={false}
        className={styles.cardLink}
      >
        <BlogCover src={article.coverUrl} featured={featured} />
        <div className={styles.cardContent}>
          <BlogMeta article={article} />
          <div className={styles.cardHeading}>
            <h2>{article.title}</h2>
            <ArrowUpRight size={19} aria-hidden="true" />
          </div>
          {article.excerpt ? <p>{article.excerpt}</p> : null}
        </div>
      </Link>
    </article>
  );
}

export function BlogList() {
  const params = useSearchParams();
  const filters = parseBlogFilters(params.get("type"), params.get("page"));
  const query = useQuery(blogListOptions(filters));
  const articles = query.data?.articles ?? [];
  const featured =
    !filters.type && filters.page === 1 ? articles[0] : undefined;
  const cards = featured ? articles.slice(1) : articles;

  return (
    <section
      id="blog-articles"
      tabIndex={-1}
      className={styles.results}
      aria-label="Danh sách bài viết"
    >
      <nav className={styles.filters} aria-label="Lọc bài viết">
        <BlogPageLink
          filters={{ type: null, page: 1 }}
          label="Tất cả"
          current={!filters.type}
        />
        {categories.map(([type, label]) => (
          <BlogPageLink
            key={type}
            filters={{ type, page: 1 }}
            label={label}
            current={type === filters.type}
          />
        ))}
      </nav>

      {query.isPending ? (
        <div className={styles.notice} role="status">
          Đang tải bài viết…
        </div>
      ) : query.isError && !query.data ? (
        <div className={styles.notice}>
          <h2>Không thể tải bài viết</h2>
          <button
            type="button"
            className={styles.action}
            onClick={() => void query.refetch()}
          >
            Thử lại
          </button>
        </div>
      ) : !articles.length ? (
        <div className={styles.notice}>
          <BookOpen size={28} strokeWidth={1.5} aria-hidden="true" />
          <h2>Chưa có bài viết</h2>
          {filters.type ? (
            <p>Thử chọn một chủ đề khác hoặc xem tất cả bài viết.</p>
          ) : null}
        </div>
      ) : (
        <>
          {featured ? <ArticleCard article={featured} featured /> : null}
          {cards.length ? (
            <div className={styles.grid}>
              {cards.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          ) : null}
        </>
      )}

      {filters.page > 1 || query.data?.hasNext ? (
        <nav className={styles.pagination} aria-label="Phân trang bài viết">
          {filters.page > 1 ? (
            <BlogPageLink
              filters={{ ...filters, page: filters.page - 1 }}
              label="Trang trước"
              paginate
            />
          ) : null}
          <span>Trang {filters.page}</span>
          {query.data?.hasNext && filters.page < 99999 ? (
            <BlogPageLink
              filters={{ ...filters, page: filters.page + 1 }}
              label="Trang sau"
              paginate
            />
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}
