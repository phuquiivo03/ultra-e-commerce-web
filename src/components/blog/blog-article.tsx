"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Breadcrumb } from "@/components/breadcrumb";
import { blogArticleOptions, BlogRequestError } from "@/lib/blog/query-options";
import { articleCollections, type ArticleCollection } from "@/lib/blog/model";
import { BlogCover } from "./blog-cover";
import { BlogMeta } from "./blog-meta";
import styles from "./blog.module.css";

export function BlogArticle({
  slug,
  collection,
}: {
  slug: string;
  collection: ArticleCollection;
}) {
  const { item, publicPath, title } = articleCollections[collection];
  const query = useQuery(blogArticleOptions(slug, collection));
  const article = query.data;
  const missing =
    query.error instanceof BlogRequestError && query.error.status === 404;

  return (
    <main id="main-content" className={styles.detail}>
      <div className={`container ${styles.container}`}>
        {article && !missing ? (
          <>
            <div className={styles.breadcrumb}>
              <Breadcrumb
                items={[
                  { label: "Trang chủ", href: "/" },
                  { label: title, href: publicPath },
                  { label: article.title },
                ]}
              />
            </div>
            <article>
              <header className={styles.detailHeader}>
                <BlogMeta article={article} collection={collection} />
                <h1>{article.title}</h1>
                {article.excerpt ? <p>{article.excerpt}</p> : null}
              </header>
              {article.coverUrl ? (
                <BlogCover src={article.coverUrl} detail />
              ) : null}
              {article.html ? (
                <div
                  className={styles.prose}
                  dangerouslySetInnerHTML={{ __html: article.html }}
                />
              ) : null}
            </article>
          </>
        ) : (
          <div className={styles.notice}>
            {query.isPending ? (
              <p role="status">Đang tải {item}…</p>
            ) : (
              <>
                <h1>
                  {missing ? `Không tìm thấy ${item}` : `Không thể tải ${item}`}
                </h1>
                {!missing ? (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => void query.refetch()}
                  >
                    Thử lại
                  </button>
                ) : null}
              </>
            )}
          </div>
        )}
        <div className={styles.articleFooter}>
          <Link href={publicPath}>
            <ArrowLeft size={17} aria-hidden="true" /> Tất cả {item}
          </Link>
        </div>
      </div>
    </main>
  );
}
