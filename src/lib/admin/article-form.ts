import "server-only";
import { RequestError } from "@/lib/server/security";

export async function readArticleForm(
  request: Request,
  maxBytes: number,
  sizeError: string,
) {
  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;") || !request.body) {
    throw new RequestError("Biểu mẫu bài viết không hợp lệ.", 415);
  }
  let size = 0;
  const tooLarge = new RequestError(sizeError, 413);
  const stream = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > maxBytes) throw tooLarge;
        controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(stream, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    if (size > maxBytes) throw tooLarge;
    throw new RequestError("Không thể đọc biểu mẫu bài viết.");
  }
}
