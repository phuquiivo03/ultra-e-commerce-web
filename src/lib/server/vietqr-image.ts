import "server-only";
import sharp from "sharp";
import { vietQrUrl, type PaymentBank } from "@/lib/payments/vietqr";

export async function paymentQrImage(
  bank: PaymentBank,
  amount: number,
  reference: string,
) {
  const response = await fetch(vietQrUrl(bank, amount, reference), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "image/svg+xml,image/png" },
  });
  const limit = 1024 * 1024;
  if (
    !response.ok ||
    !/^(image\/svg\+xml|image\/png)(;|$)/i.test(
      response.headers.get("content-type") ?? "",
    ) ||
    Number(response.headers.get("content-length")) > limit
  ) {
    await response.body?.cancel();
    throw new Error("invalid_qr_response");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("invalid_qr_response");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("qr_response_too_large");
    }
    chunks.push(value);
  }
  const input = Buffer.concat(chunks);
  // Block references, entities and scripts before passing external SVG to librsvg.
  const svgText = input
    .toString("utf8")
    .replace(
      /(?:xlink:)?href\s*=\s*["'](?:data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=\s]+|#[A-Za-z0-9_-]+)["']/gi,
      "",
    )
    .replace(/url\(#[A-Za-z0-9_-]+\)/gi, "");
  if (
    /<!DOCTYPE|<!ENTITY|<script|<foreignObject|(?:href|url)\s*[:=(]/i.test(
      svgText,
    )
  )
    throw new Error("unsafe_qr_image");
  const image = sharp(input, { limitInputPixels: 4_000_000 });
  const metadata = await image.metadata();
  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width < 480 ||
    metadata.height < 480 ||
    metadata.width > 2000 ||
    metadata.height > 2000
  )
    throw new Error("invalid_qr_dimensions");
  return image
    .resize({ width: 540, withoutEnlargement: true })
    .png()
    .toBuffer();
}
