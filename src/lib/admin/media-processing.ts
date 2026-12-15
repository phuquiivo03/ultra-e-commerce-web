import sharp from "sharp";

export async function convertImageToWebp(bytes: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(bytes), { limitInputPixels: 80_000_000 })
    .rotate()
    .webp({ quality: 85, effort: 4 })
    .toBuffer();
}

export function matchesImageMimeType(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  }
  if (mimeType === "image/webp") {
    const decoder = new TextDecoder();
    return decoder.decode(bytes.subarray(0, 4)) === "RIFF"
      && decoder.decode(bytes.subarray(8, 12)) === "WEBP";
  }
  return false;
}
