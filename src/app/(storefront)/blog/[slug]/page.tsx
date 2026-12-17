import {
  BlogArticlePage,
  blogArticleMetadata,
} from "@/components/blog/blog-article-page";

export function generateMetadata({ params }: PageProps<"/blog/[slug]">) {
  return blogArticleMetadata({ params, collection: "articles" });
}

export default function Page({ params }: PageProps<"/blog/[slug]">) {
  return <BlogArticlePage params={params} collection="articles" />;
}
