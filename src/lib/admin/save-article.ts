import { articleCollections, type ArticleCollection } from "@/lib/blog/model";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireArticleAccess } from "@/lib/admin/article-access";
import { prepareArticleContent } from "@/lib/admin/article-content";
import { readArticleForm } from "@/lib/admin/article-form";
import {
  articleContentMaxBytes,
  articleCoverMaxBytes,
  articleCoverTypes,
  articleIdPattern,
  articleSlug,
  articleSlugPattern,
} from "@/lib/admin/articles";
import { articleImageBucket } from "@/lib/articles/model";
import {
  convertImageToWebp,
  matchesImageMimeType,
} from "@/lib/admin/media-processing";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  RequestError,
} from "@/lib/server/security";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

const maxRequestBytes =
  articleCoverMaxBytes + articleContentMaxBytes + 16 * 1024;

function readText(form: FormData, key: string) {
  const value = form.get(key);
  if (typeof value === "string") return value.trim();
  return "";
}

async function articleCover(file: File) {
  if (
    !articleCoverTypes.includes(file.type) ||
    file.size > articleCoverMaxBytes ||
    file.size === 0
  ) {
    throw new RequestError(
      "Ảnh bìa phải là JPEG, PNG hoặc WebP và tối đa 4 MB.",
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageMimeType(bytes, file.type)) {
    throw new RequestError("Nội dung tệp không khớp định dạng ảnh.");
  }
  let webp: Buffer;
  try {
    webp = await convertImageToWebp(bytes);
  } catch {
    throw new RequestError("Không thể đọc hoặc chuyển ảnh bìa sang WebP.");
  }
  if (webp.byteLength > articleCoverMaxBytes) {
    throw new RequestError("Ảnh bìa sau khi chuyển sang WebP vượt quá 4 MB.");
  }
  return webp;
}

export async function saveArticle(
  request: Request,
  updating: boolean,
  collection: ArticleCollection = "articles",
) {
  const { adminPath, cacheTag, item, labels } = articleCollections[collection];
  const staleMessage = `Nội dung đã thay đổi. Hãy mở lại ${item} trước khi tiếp tục chỉnh sửa.`;
  try {
    checkOrigin(request, { requireJson: false });
    await requireArticleAccess();
    const form = await readArticleForm(
      request,
      maxRequestBytes,
      "Biểu mẫu hoặc ảnh bìa vượt giới hạn dung lượng.",
    );
    const title = readText(form, "title");
    const excerpt = readText(form, "excerpt");
    const type = readText(form, "type");
    const source = readText(form, "content_html");
    const slug = readText(form, "slug") || articleSlug(title);
    const id = updating ? readText(form, "id") : crypto.randomUUID();
    const updatedAt = readText(form, "updated_at");
    const file = form.get("cover");
    const removeCover = form.get("remove_cover") === "true";

    if (
      !title ||
      title.length > 200 ||
      excerpt.length > 500 ||
      !Object.hasOwn(labels, type)
    ) {
      throw new RequestError(`Hãy kiểm tra tiêu đề, tóm tắt và loại ${item}.`);
    }
    if (Buffer.byteLength(source) > articleContentMaxBytes) {
      throw new RequestError(`Nội dung ${item} vượt giới hạn dung lượng.`, 413);
    }
    if (
      !articleIdPattern.test(id) ||
      (updating && !updatedAt) ||
      (file !== null && (!(file instanceof File) || removeCover))
    ) {
      throw new RequestError(`Biểu mẫu ${item} không hợp lệ.`);
    }
    const { html, markdown, hasContent } = prepareArticleContent(source);
    if (!hasContent) throw new RequestError(`Hãy nhập nội dung ${item}.`);

    const client = createPrivilegedSupabase();
    let previous = null;
    if (updating) {
      const result = await client
        .from(collection)
        .select("slug, cover_url, updated_at, is_published")
        .eq("id", id)
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new RequestError(`Không tìm thấy ${item}.`, 404);
      if (result.data.updated_at !== updatedAt)
        throw new RequestError(staleMessage, 409);
      previous = result.data;
    }
    if (
      slug !== previous?.slug &&
      (slug.length > 120 || !new RegExp(`^${articleSlugPattern}$`).test(slug))
    ) {
      throw new RequestError(
        "Slug cần có chữ thường không dấu, số hoặc dấu gạch ngang.",
      );
    }

    const bucket = client.storage.from(articleImageBucket);
    async function cleanupCover(path: string) {
      try {
        const { error } = await bucket.remove([path]);
        if (error) throw error;
      } catch (error) {
        console.error("Article cover cleanup failed", { path, error });
      }
    }

    const coverFolder =
      collection === "projects" ? `projects/${id}` : `admin/${id}`;
    let newPath: string | null = null;
    let coverUrl = removeCover ? null : (previous?.cover_url ?? null);
    if (file instanceof File) {
      const webp = await articleCover(file);
      newPath = `${coverFolder}/${crypto.randomUUID()}.webp`;
      const { error } = await bucket.upload(newPath, webp, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: "31536000",
      });
      if (error)
        throw new RequestError(
          "Không thể lưu ảnh bìa lên Supabase Storage.",
          502,
        );
      coverUrl = bucket.getPublicUrl(newPath).data.publicUrl;
    }

    const values = {
      title,
      slug,
      type,
      excerpt: excerpt || null,
      content: markdown,
      content_html: html,
      cover_url: coverUrl,
    };
    const mutation = updating
      ? client
          .from(collection)
          .update(values)
          .eq("id", id)
          .eq("updated_at", updatedAt)
      : client.from(collection).insert({ id, ...values });
    const result = await mutation
      .select("id, slug, cover_url, updated_at, is_published")
      .maybeSingle();
    if (result.error) {
      // A PostgreSQL error code confirms rollback. An interrupted response may have committed.
      if (newPath && /^[\dA-Z]{5}$/.test(result.error.code))
        await cleanupCover(newPath);
      if (result.error.code === "23505")
        throw new RequestError(`Slug này đã được dùng cho ${item} khác.`, 409);
      throw result.error;
    }
    if (!result.data) {
      if (newPath) await cleanupCover(newPath);
      throw new RequestError(staleMessage, 409);
    }

    if (previous?.cover_url && previous.cover_url !== coverUrl) {
      const prefix = bucket.getPublicUrl(`${coverFolder}/`).data.publicUrl;
      const filename = previous.cover_url.startsWith(prefix)
        ? previous.cover_url.slice(prefix.length)
        : "";
      if (
        filename.endsWith(".webp") &&
        articleIdPattern.test(filename.slice(0, -5))
      ) {
        await cleanupCover(`${coverFolder}/${filename}`);
      }
    }

    if (previous?.is_published) revalidateTag(cacheTag, { expire: 0 });
    revalidatePath(adminPath);
    revalidatePath(`${adminPath}/${id}/edit`);
    return Response.json(
      { article: result.data },
      { status: updating ? 200 : 201, headers: privateHeaders },
    );
  } catch (error) {
    const failure = publicError(error);
    if (!(error instanceof RequestError) && failure.status >= 500)
      console.error("Article save failed", error);
    return Response.json(
      { error: failure.message },
      { status: failure.status, headers: privateHeaders },
    );
  }
}
