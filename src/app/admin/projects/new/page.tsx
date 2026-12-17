import type { Metadata } from "next";
import { ArticleEditor } from "@/components/admin/article-editor";
import { requireArticlePage } from "@/lib/admin/article-access";

export const metadata: Metadata = {
  title: "Tạo đề tài | Quản trị VOLT Store",
};

export default async function NewProjectPage() {
  await requireArticlePage();
  return <ArticleEditor collection="projects" />;
}
