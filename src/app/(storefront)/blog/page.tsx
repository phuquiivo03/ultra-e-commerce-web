import { BlogPage, blogListMetadata } from "@/components/blog/blog-page";

export function generateMetadata({ searchParams }: PageProps<"/blog">) {
  return blogListMetadata({ searchParams, collection: "articles" });
}

export default function Page({ searchParams }: PageProps<"/blog">) {
  return <BlogPage searchParams={searchParams} collection="articles" />;
}
