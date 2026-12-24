import { requireArticleAccess } from "@/lib/admin/article-access";
import { requirePermission } from "@/lib/auth/authorization";
import { readArticleForm } from "@/lib/admin/article-form";
import { articleCoverMaxBytes, articleCoverTypes } from "@/lib/admin/articles";
import {
  convertImageToWebp,
  matchesImageMimeType,
} from "@/lib/admin/media-processing";
import { articleImageBucket, articleImageFolder } from "@/lib/articles/model";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  RequestError,
} from "@/lib/server/security";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    checkOrigin(request, { requireJson: false });
    const { searchParams } = new URL(request.url);
    if (searchParams.get("scope") === "product") {
      await requirePermission(searchParams.has("productId") ? "products.update" : "products.create");
    } else {
      await requireArticleAccess();
    }
    const form = await readArticleForm(
      request,
      articleCoverMaxBytes + 16 * 1024,
      "Ảnh nội dung vượt giới hạn 4 MB.",
    );
    const file = form.get("file");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > articleCoverMaxBytes ||
      !articleCoverTypes.includes(file.type)
    ) {
      throw new RequestError(
        "Chọn ảnh JPEG, PNG hoặc WebP có dung lượng tối đa 4 MB.",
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
      throw new RequestError(
        "Không thể đọc hoặc chuyển ảnh nội dung sang WebP.",
      );
    }
    if (webp.byteLength > articleCoverMaxBytes) {
      throw new RequestError("Ảnh sau khi chuyển sang WebP vượt quá 4 MB.");
    }

    const bucket = createPrivilegedSupabase().storage.from(articleImageBucket);
    const path = `${articleImageFolder}/${crypto.randomUUID()}.webp`;
    const { error } = await bucket.upload(path, webp, {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "31536000",
    });
    if (error)
      throw new RequestError(
        "Không thể lưu ảnh nội dung lên Supabase Storage.",
        502,
      );

    return Response.json(
      { url: bucket.getPublicUrl(path).data.publicUrl },
      { status: 201, headers: privateHeaders },
    );
  } catch (error) {
    const failure = publicError(error);
    return Response.json(
      { error: failure.message },
      { status: failure.status, headers: privateHeaders },
    );
  }
}
