import "server-only";
import sharp from "sharp";
import { MAX_FILE_BYTES, imageTypes } from "./model";
import { RequestError } from "@/lib/server/security";

export async function readImageBytes(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES)
    throw new RequestError("Ảnh vượt quá 5 MB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("Ảnh trống.");
  const chunks: Uint8Array[] = [];
  let count = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    count += value.length;
    if (count > MAX_FILE_BYTES) {
      await reader.cancel();
      throw new RequestError("Ảnh vượt quá 5 MB.", 413);
    }
    chunks.push(value);
  }
  if (!count) throw new RequestError("Ảnh trống.");
  return Buffer.concat(chunks);
}
export async function processSourcingImage(bytes: Uint8Array, mime: string) {
  if (!imageTypes.includes(mime) || bytes.length > MAX_FILE_BYTES)
    throw new RequestError("Chỉ hỗ trợ ảnh JPG, PNG, WebP tối đa 5 MB.");
  try {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (
      !meta.width ||
      !meta.height ||
      meta.width > 12000 ||
      meta.height > 12000 ||
      (meta.pages ?? 1) > 1 ||
      (
        { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as Record<
          string,
          string
        >
      )[meta.format ?? ""] !== mime
    )
      throw Error();
    // Decode/re-encode strips EXIF/GPS and disallows SVG, animation and MIME spoofing.
    const { data, info } = await image
      .rotate()
      .resize({
        width: 4000,
        height: 4000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
    if (data.length > MAX_FILE_BYTES) throw Error();
    return { bytes: data, width: info.width, height: info.height };
  } catch {
    throw new RequestError(
      "Không đọc được ảnh. Hãy chọn ảnh JPG, PNG hoặc WebP tĩnh, kích thước tối đa 12.000 px và 40 megapixel.",
    );
  }
}
