import sharp from "sharp";

export async function convertImageToWebp(bytes: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(bytes), { limitInputPixels: 80_000_000 })
    .rotate()
    .webp({ quality: 85, effort: 4 })
    .toBuffer();
}
