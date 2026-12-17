import { AdminArticleList } from "@/components/admin/admin-article-list";

export const metadata = { title: "Đề tài | Quản trị VOLT Store" };

export default function Page({ searchParams }: PageProps<"/admin/projects">) {
  return <AdminArticleList searchParams={searchParams} collection="projects" />;
}
