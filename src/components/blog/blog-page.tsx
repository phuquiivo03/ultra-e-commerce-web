import type { Metadata } from "next";
import { Suspense } from "react";
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";
import { Breadcrumb } from "@/components/breadcrumb";
import { BlogList } from "@/components/blog/blog-list";
import styles from "@/components/blog/blog.module.css";
import {
  articleCollections,
  blogSearch,
  parseBlogFilters,
  type ArticleCollection,
} from "@/lib/blog/model";
import { blogListOptions } from "@/lib/blog/query-options";
import { getBlogList } from "@/lib/blog/queries";

type BlogPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
  collection: ArticleCollection;
};

export async function blogListMetadata({
  searchParams,
  collection,
}: BlogPageProps): Promise<Metadata> {
  const { type, page } = await searchParams;
  const { title, description, publicPath } = articleCollections[collection];
  return {
    title: `${title} | VOLT Store`,
    description,
    alternates: {
      canonical: `${publicPath}${blogSearch(parseBlogFilters(type, page, collection))}`,
    },
  };
}

async function ArticleResults({ searchParams, collection }: BlogPageProps) {
  const { type, page } = await searchParams;
  const filters = parseBlogFilters(type, page, collection);
  const list = await getBlogList(filters, collection);
  const queryClient = new QueryClient();
  queryClient.setQueryData(blogListOptions(filters, collection).queryKey, list);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BlogList collection={collection} />
    </HydrationBoundary>
  );
}

export function BlogPage({ searchParams, collection }: BlogPageProps) {
  const { title, item, description } = articleCollections[collection];
  return (
    <main id="main-content" className={styles.page}>
      <div className={`container ${styles.container}`}>
        <div className={styles.breadcrumb}>
          <Breadcrumb
            items={[{ label: "Trang chủ", href: "/" }, { label: title }]}
          />
        </div>
        <header className={styles.intro}>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        <Suspense
          fallback={
            <div className={styles.notice} role="status">
              Đang tải {item}…
            </div>
          }
        >
          <ArticleResults searchParams={searchParams} collection={collection} />
        </Suspense>
      </div>
    </main>
  );
}
