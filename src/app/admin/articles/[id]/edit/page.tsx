import { EditArticle } from "@/components/admin/edit-article";

export const metadata = { title: "Chỉnh sửa bài viết | Quản trị VOLT Store" };

export default function Page({
  params,
}: PageProps<"/admin/articles/[id]/edit">) {
  return <EditArticle params={params} collection="articles" />;
}
