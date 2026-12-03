import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/authorization";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import { convertImageToWebp } from "@/lib/admin/media-processing";
import { checkOrigin, privateHeaders, publicError, RequestError } from "@/lib/server/security";

function uuid(value: unknown) { return typeof value === "string" && /^[-a-f0-9]{36}$/i.test(value) ? value : null; }

export async function POST(request: Request) {
  let uploadedAsset: { bucket: "product-images" | "datasheets"; path: string } | null = null;
  try {
    checkOrigin(request, { requireJson: false });
    const { user } = await requirePermission("media.manage");
    const client = createPrivilegedSupabase();
    const contentType = request.headers.get("content-type") ?? "";
    let productId: string | null = null; let url = ""; let file: File | null = null; let kind = "image"; let title = "Tài liệu kỹ thuật"; let documentType = "datasheet";
    if (contentType.startsWith("multipart/form-data")) {
      const form = await request.formData(); productId = uuid(form.get("productId")); kind = form.get("kind") === "document" ? "document" : "image"; title = typeof form.get("title") === "string" ? String(form.get("title")).trim().slice(0, 200) || title : title; documentType = typeof form.get("documentType") === "string" ? String(form.get("documentType")) : documentType; const value = form.get("file"); file = value instanceof File ? value : null;
      if (!file || !productId) throw new RequestError("Tệp hoặc sản phẩm không hợp lệ.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (kind === "document") {
        if (file.type !== "application/pdf" || file.size > 25 * 1024 * 1024 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new RequestError("Tài liệu phải là PDF hợp lệ và nhỏ hơn 25 MB.");
        const path = `admin/${productId}/${crypto.randomUUID()}.pdf`;
        const upload = await client.storage.from("datasheets").upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
        if (upload.error) throw new RequestError("Không thể lưu tài liệu vào Storage.", 502);
        uploadedAsset = { bucket: "datasheets", path };
        url = client.storage.from("datasheets").getPublicUrl(path).data.publicUrl;
      } else {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new RequestError("Ảnh phải là JPEG, PNG hoặc WebP và nhỏ hơn 10 MB.");
        const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        const png = bytes.length >= 8 && bytes.slice(0, 8).every((value, index) => value === [137, 80, 78, 71, 13, 10, 26, 10][index]);
        const webp = bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
        if ((file.type === "image/jpeg" && !jpeg) || (file.type === "image/png" && !png) || (file.type === "image/webp" && !webp)) throw new RequestError("Nội dung tệp không khớp định dạng ảnh.");
        let webpBytes: Buffer;
        try {
          webpBytes = await convertImageToWebp(bytes);
        } catch {
          throw new RequestError("Không thể đọc hoặc chuyển đổi ảnh sang WebP.");
        }
        if (webpBytes.byteLength > 10 * 1024 * 1024) throw new RequestError("Ảnh sau khi chuyển sang WebP phải nhỏ hơn 10 MB.");
        // The object name is generated server-side; uploaded filenames are never trusted.
        const path = `admin/${productId}/${crypto.randomUUID()}.webp`;
        const upload = await client.storage.from("product-images").upload(path, webpBytes, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
        if (upload.error) throw new RequestError("Không thể lưu tệp vào Storage.", 502);
        uploadedAsset = { bucket: "product-images", path };
        url = client.storage.from("product-images").getPublicUrl(path).data.publicUrl;
      }
    } else {
      const body = await request.json(); productId = uuid(body.productId); url = typeof body.url === "string" ? body.url.trim() : "";
      if (!productId || !/^https:\/\//i.test(url)) throw new RequestError("URL ảnh HTTPS không hợp lệ.");
    }
    const product = await client.from("products").select("id").eq("id", productId).maybeSingle();
    if (product.error || !product.data) throw new RequestError("Không tìm thấy sản phẩm.", 404);
    if (kind === "document") {
      const result = await client.from("product_documents").insert({ product_id: productId, title, document_type: documentType, url, file_size: file?.size ?? null, sort_order: 0 }).select("id,title,document_type,url,description,version").single();
      if (result.error) throw new RequestError("Không thể liên kết tài liệu với sản phẩm.", 409);
      await client.from("admin_audit_logs").insert({ actor_id: user.id, action: "product.document_added", entity_type: "product", entity_id: productId, after_data: { document_id: result.data.id, url } });
      revalidatePath(`/admin/products/${productId}/edit`); return NextResponse.json({ document: result.data }, { headers: privateHeaders });
    }
    const current = await client.from("product_images").select("sort_order").eq("product_id", productId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const result = await client.from("product_images").insert({ product_id: productId, url, sort_order: Number(current.data?.sort_order ?? -1) + 1, alt_text: "", image_type: "photo" }).select("id,url,alt_text,sort_order").single();
    if (result.error) throw new RequestError("Không thể liên kết ảnh với sản phẩm.", 409);
    await client.from("admin_audit_logs").insert({ actor_id: user.id, action: "product.image_added", entity_type: "product", entity_id: productId, after_data: { image_id: result.data.id, url } });
    revalidatePath(`/admin/products/${productId}/edit`);
    return NextResponse.json({ image: result.data }, { headers: privateHeaders });
  } catch (error) {
    if (uploadedAsset) {
      try {
        const cleanup = createPrivilegedSupabase();
        await cleanup.storage.from(uploadedAsset.bucket).remove([uploadedAsset.path]);
      } catch {
        // Preserve the original API error. A later storage cleanup can remove
        // an object only if the linking transaction itself failed.
      }
    }
    const e = publicError(error); return NextResponse.json({ error: e.message }, { status: e.status, headers: privateHeaders });
  }
}
