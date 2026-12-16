import { revalidatePath, revalidateTag } from "next/cache";
import { requireArticleAccess } from "@/lib/admin/article-access";
import { articleIdPattern } from "@/lib/admin/articles";
import { hasArticleContent, renderArticleHtml } from "@/lib/articles/content";
import { blogCacheTag, isBlogSlug } from "@/lib/blog/model";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  readJson,
  RequestError,
} from "@/lib/server/security";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

const summary = "id, slug, cover_url, updated_at, is_published";
const conflict =
  "Bài viết đã thay đổi. Hãy mở lại bài trước khi đổi trạng thái.";

export async function PATCH(request: Request) {
  try {
    checkOrigin(request);
    await requireArticleAccess();
    const { id, updated_at, is_published } = await readJson(request, 2048);
    if (
      typeof id !== "string" ||
      !articleIdPattern.test(id) ||
      typeof updated_at !== "string" ||
      !updated_at ||
      updated_at.length > 64 ||
      typeof is_published !== "boolean"
    ) {
      throw new RequestError("Trạng thái bài viết không hợp lệ.");
    }

    const client = createPrivilegedSupabase();
    const article = await client
      .from("articles")
      .select(`${summary}, title, content, content_html`)
      .eq("id", id)
      .maybeSingle();
    if (article.error) throw article.error;
    if (!article.data) throw new RequestError("Không tìm thấy bài viết.", 404);

    const { title, content, content_html, ...current } = article.data;
    if (current.updated_at !== updated_at)
      throw new RequestError(conflict, 409);
    if (current.is_published === is_published) {
      return Response.json({ article: current }, { headers: privateHeaders });
    }
    if (
      is_published &&
      (!title.trim() ||
        !isBlogSlug(current.slug) ||
        !hasArticleContent(renderArticleHtml(content_html, content)))
    ) {
      throw new RequestError(
        "Hãy lưu tiêu đề, slug hợp lệ và nội dung trước khi xuất bản.",
      );
    }

    const updated = await client
      .from("articles")
      .update({
        is_published,
        published_at: is_published ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .eq("updated_at", updated_at)
      .select(summary)
      .maybeSingle();
    if (updated.error) throw updated.error;
    if (!updated.data) throw new RequestError(conflict, 409);

    revalidateTag(blogCacheTag, { expire: 0 });
    revalidatePath("/admin/articles");
    revalidatePath(`/admin/articles/${id}/edit`);
    return Response.json(
      { article: updated.data },
      { headers: privateHeaders },
    );
  } catch (error) {
    const failure = publicError(error);
    if (!(error instanceof RequestError) && failure.status >= 500) {
      console.error("Article publication failed", error);
    }
    return Response.json(
      { error: failure.message },
      { status: failure.status, headers: privateHeaders },
    );
  }
}
