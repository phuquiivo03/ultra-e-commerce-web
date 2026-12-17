import { AdminArticleList } from "@/components/admin/admin-article-list";

export const metadata = { title: "Bài viết | Quản trị VOLT Store" };

export default function Page({ searchParams }: PageProps<"/admin/articles">) {
  return <AdminArticleList searchParams={searchParams} collection="articles" />;
}
