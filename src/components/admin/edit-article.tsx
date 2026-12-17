import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/admin/article-editor";
import { requireArticlePage } from "@/lib/admin/article-access";
import { renderArticleHtml } from "@/lib/articles/content";
import { articleIdPattern } from "@/lib/admin/articles";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

import type { ArticleCollection } from "@/lib/blog/model";

export async function EditArticle({
  params,
  collection,
}: {
  params: Promise<{ id: string }>;
  collection: ArticleCollection;
}) {
  await requireArticlePage();
  const { id } = await params;
  if (!articleIdPattern.test(id)) notFound();
  const { data, error } = await createPrivilegedSupabase()
    .from(collection)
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
      collection={collection}
      initial={{
        ...fields,
        content_html: renderArticleHtml(content_html, content),
      }}
    />
  );
}
