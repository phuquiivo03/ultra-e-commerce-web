import { EditArticle } from "@/components/admin/edit-article";

export const metadata = { title: "Chỉnh sửa đề tài | Quản trị VOLT Store" };

export default function Page({
  params,
}: PageProps<"/admin/projects/[id]/edit">) {
  return <EditArticle params={params} collection="projects" />;
}
