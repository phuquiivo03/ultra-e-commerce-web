import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";
import { BlogArticle } from "@/components/blog/blog-article";
import { blogArticlePath, type ArticleCollection } from "@/lib/blog/model";
import { blogArticleOptions } from "@/lib/blog/query-options";
import { getBlogArticle } from "@/lib/blog/queries";

type ArticlePageProps = {
  params: Promise<{ slug: string }>;
  collection: ArticleCollection;
};

export async function blogArticleMetadata({
  params,
  collection,
}: ArticlePageProps): Promise<Metadata> {
  const article = await getBlogArticle((await params).slug, collection);
  if (!article) notFound();
  const url = blogArticlePath(article.slug, collection);
  const title = `${article.title} | VOLT Store`;
  const description =
    article.excerpt ?? `Đọc ${article.title} trên VOLT Store.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title,
      description,
      url,
      publishedTime: article.publishedAt,
      images: article.coverUrl ? [article.coverUrl] : undefined,
    },
  };
}

export async function BlogArticlePage({
  params,
  collection,
}: ArticlePageProps) {
  const article = await getBlogArticle((await params).slug, collection);
  if (!article) notFound();
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    blogArticleOptions(article.slug, collection).queryKey,
    article,
  );
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BlogArticle slug={article.slug} collection={collection} />
    </HydrationBoundary>
  );
}
