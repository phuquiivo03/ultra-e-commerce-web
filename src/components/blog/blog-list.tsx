"use client";

import { type MouseEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen } from "lucide-react";
import { projectCategoryGroups } from "@/data/projects";
import {
  articleCollections,
  blogArticlePath,
  type ArticleCollection,
  blogSearch,
  parseBlogFilters,
  type BlogFilters,
  type BlogSummary,
} from "@/lib/blog/model";
import { blogListOptions } from "@/lib/blog/query-options";
import { BlogCover } from "./blog-cover";
import { BlogMeta } from "./blog-meta";
import styles from "./blog.module.css";

function BlogPageLink({
  filters,
  collection,
  label,
  current,
  paginate = false,
}: {
  filters: BlogFilters;
  collection: ArticleCollection;
  label: string;
  current?: boolean;
  paginate?: boolean;
}) {
  const href = `${articleCollections[collection].publicPath}${blogSearch(filters)}`;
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
  collection,
  featured = false,
}: {
  article: BlogSummary;
  collection: ArticleCollection;
  featured?: boolean;
}) {
  return (
    <article className={featured ? styles.featured : styles.card}>
      <Link
        href={blogArticlePath(article.slug, collection)}
        prefetch={false}
        className={styles.cardLink}
      >
        <BlogCover src={article.coverUrl} featured={featured} />
        <div className={styles.cardContent}>
          <BlogMeta article={article} collection={collection} />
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

export function BlogList({ collection }: { collection: ArticleCollection }) {
  const { item, labels } = articleCollections[collection];
  const projects = collection === "projects";
  const params = useSearchParams();
  const filters = parseBlogFilters(
    params.get("type"),
    params.get("page"),
    collection,
  );
  const query = useQuery(blogListOptions(filters, collection));
  const articles = query.data?.articles ?? [];
  const featured =
    !projects && !filters.type && filters.page === 1 ? articles[0] : undefined;
  const cards = featured ? articles.slice(1) : articles;

  return (
    <section
      id="blog-articles"
      tabIndex={-1}
      className={
        projects ? `${styles.results} ${styles.projectResults}` : styles.results
      }
      aria-label={`Danh sách ${item}`}
    >
      <nav className={styles.filters} aria-label={`Lọc ${item}`}>
        <BlogPageLink
          collection={collection}
          filters={{ type: null, page: 1 }}
          label="Tất cả"
          current={!filters.type}
        />
        {projects
          ? projectCategoryGroups.map((group) => (
              <div key={group.id} className={styles.filterGroup}>
                <BlogPageLink
                  collection={collection}
                  filters={{ type: group.id, page: 1 }}
                  label={group.label}
                  current={group.id === filters.type}
                />
                <div role="group" aria-label={group.label}>
                  {group.types.map((type) => (
                    <BlogPageLink
                      key={type.id}
                      collection={collection}
                      filters={{ type: type.id, page: 1 }}
                      label={type.label}
                      current={type.id === filters.type}
                    />
                  ))}
                </div>
              </div>
            ))
          : Object.entries(labels).map(([type, label]) => (
              <BlogPageLink
                key={type}
                collection={collection}
                filters={{ type, page: 1 }}
                label={label}
                current={type === filters.type}
              />
            ))}
      </nav>

      {query.isPending ? (
        <div className={styles.notice} role="status">
          Đang tải {item}…
        </div>
      ) : query.isError && !query.data ? (
        <div className={styles.notice}>
          <h2>Không thể tải {item}</h2>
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
          <h2>Chưa có {item}</h2>
          {filters.type ? (
            <p>Thử chọn một chủ đề khác hoặc xem tất cả {item}.</p>
          ) : null}
        </div>
      ) : (
        <>
          {featured ? (
            <ArticleCard article={featured} collection={collection} featured />
          ) : null}
          {cards.length ? (
            <div className={styles.grid}>
              {cards.map((article) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  collection={collection}
                />
              ))}
            </div>
          ) : null}
        </>
      )}

      {filters.page > 1 || query.data?.hasNext ? (
        <nav className={styles.pagination} aria-label={`Phân trang ${item}`}>
          {filters.page > 1 ? (
            <BlogPageLink
              collection={collection}
              filters={{ ...filters, page: filters.page - 1 }}
              label="Trang trước"
              paginate
            />
          ) : null}
          <span>Trang {filters.page}</span>
          {query.data?.hasNext && filters.page < 99999 ? (
            <BlogPageLink
              collection={collection}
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
