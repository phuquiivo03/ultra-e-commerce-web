import { revalidatePath, revalidateTag } from "next/cache";
import { requireArticleAccess } from "@/lib/admin/article-access";
import { articleIdPattern } from "@/lib/admin/articles";
import { hasArticleContent, renderArticleHtml } from "@/lib/articles/content";
import {
  articleCollections,
  isBlogSlug,
  type ArticleCollection,
} from "@/lib/blog/model";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  readJson,
  RequestError,
} from "@/lib/server/security";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

const summary = "id, slug, cover_url, updated_at, is_published";

export async function changeArticlePublication(
  request: Request,
  collection: ArticleCollection = "articles",
) {
  const { adminPath, cacheTag, item } = articleCollections[collection];
  const conflict = `Nội dung đã thay đổi. Hãy mở lại ${item} trước khi đổi trạng thái.`;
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
      throw new RequestError(`Trạng thái ${item} không hợp lệ.`);
    }

    const client = createPrivilegedSupabase();
    const article = await client
      .from(collection)
      .select(`${summary}, title, content, content_html`)
      .eq("id", id)
      .maybeSingle();
    if (article.error) throw article.error;
    if (!article.data) throw new RequestError(`Không tìm thấy ${item}.`, 404);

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
      .from(collection)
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

    revalidateTag(cacheTag, { expire: 0 });
    revalidatePath(adminPath);
    revalidatePath(`${adminPath}/${id}/edit`);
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
