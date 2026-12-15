import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/admin/article-editor";
import { requireArticlePage } from "@/lib/admin/article-access";
import { renderArticleHtml } from "@/lib/articles/content";
import { articleIdPattern } from "@/lib/admin/articles";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Chỉnh sửa bài viết | Quản trị VOLT Store",
};

export default async function EditArticlePage({
  params,
}: PageProps<"/admin/articles/[id]/edit">) {
  await requireArticlePage();
  const { id } = await params;
  if (!articleIdPattern.test(id)) notFound();
  const { data, error } = await createPrivilegedSupabase()
    .from("articles")
    .select(
      "id, title, slug, type, excerpt, content, content_html, cover_url, is_published, updated_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Không thể tải bài viết.", { cause: error });
  if (!data) notFound();

  const { content, content_html, ...fields } = data;
  return (
    <ArticleEditor
      key={id}
      initial={{
        ...fields,
        content_html: renderArticleHtml(content_html, content),
      }}
    />
  );
}
