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
import { blogSearch, parseBlogFilters } from "@/lib/blog/model";
import { blogListOptions } from "@/lib/blog/query-options";
import { getBlogList } from "@/lib/blog/queries";

type BlogPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};
const description =
  "Dự án điện tử, đánh giá linh kiện và tin tức từ VOLT Store.";

export async function generateMetadata({
  searchParams,
}: BlogPageProps): Promise<Metadata> {
  const { type, page } = await searchParams;
  return {
    title: "Bài viết | VOLT Store",
    description,
    alternates: {
      canonical: `/blog${blogSearch(parseBlogFilters(type, page))}`,
    },
  };
}

async function ArticleResults({ searchParams }: BlogPageProps) {
  const { type, page } = await searchParams;
  const filters = parseBlogFilters(type, page);
  const list = await getBlogList(filters);
  const queryClient = new QueryClient();
  queryClient.setQueryData(blogListOptions(filters).queryKey, list);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BlogList />
    </HydrationBoundary>
  );
}

export default function BlogPage({ searchParams }: BlogPageProps) {
  return (
    <main id="main-content" className={styles.page}>
      <div className={`container ${styles.container}`}>
        <div className={styles.breadcrumb}>
          <Breadcrumb
            items={[{ label: "Trang chủ", href: "/" }, { label: "Bài viết" }]}
          />
        </div>
        <header className={styles.intro}>
          <h1>Bài viết</h1>
          <p>{description}</p>
        </header>
        <Suspense
          fallback={
            <div className={styles.notice} role="status">
              Đang tải bài viết…
            </div>
          }
        >
          <ArticleResults searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
