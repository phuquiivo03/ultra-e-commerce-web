import type { Metadata } from "next";
import { ArticleEditor } from "@/components/admin/article-editor";
import { requireArticlePage } from "@/lib/admin/article-access";

export const metadata: Metadata = {
  title: "Tạo bài viết | Quản trị VOLT Store",
};

export default async function NewArticlePage() {
  await requireArticlePage();
  return <ArticleEditor />;
}
