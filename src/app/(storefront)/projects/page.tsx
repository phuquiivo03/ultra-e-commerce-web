import { BlogPage, blogListMetadata } from "@/components/blog/blog-page";

export function generateMetadata({ searchParams }: PageProps<"/projects">) {
  return blogListMetadata({ searchParams, collection: "projects" });
}

export default function Page({ searchParams }: PageProps<"/projects">) {
  return <BlogPage searchParams={searchParams} collection="projects" />;
}
