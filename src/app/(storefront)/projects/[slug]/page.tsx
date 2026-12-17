import {
  BlogArticlePage,
  blogArticleMetadata,
} from "@/components/blog/blog-article-page";

export function generateMetadata({ params }: PageProps<"/projects/[slug]">) {
  return blogArticleMetadata({ params, collection: "projects" });
}

export default function Page({ params }: PageProps<"/projects/[slug]">) {
  return <BlogArticlePage params={params} collection="projects" />;
}
