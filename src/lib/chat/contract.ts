export const chatLimits = {
  bodyBytes: 16_384,
  messages: 10,
  messageCharacters: 2_000,
  inputTokens: 8_000,
  outputTokens: 800,
  rounds: 3,
  tools: 3,
  timeoutMs: 20_000,
  perMinute: 5,
  perDay: 500,
} as const;

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ChatSource = {
  id: string;
  kind: "product" | "articles" | "projects";
  name: string;
  href: string;
  image?: string;
  price?: number;
  priceMax?: number;
  availability?: "in-stock" | "out-of-stock";
};

export function parseChatRequest(body: Record<string, unknown>) {
  if (
    typeof body.requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.requestId,
    ) ||
    !Array.isArray(body.messages) ||
    !body.messages.length ||
    body.messages.length > chatLimits.messages
  )
    throw new Error("Yêu cầu hội thoại không hợp lệ.");
  const messages: ChatMessage[] = body.messages.map((value: unknown) => {
    if (
      !value ||
      typeof value !== "object" ||
      !("role" in value) ||
      !("content" in value) ||
      (value.role !== "user" && value.role !== "assistant") ||
      typeof value.content !== "string" ||
      value.content.length > chatLimits.messageCharacters ||
      !value.content.trim()
    )
      throw new Error("Tin nhắn không hợp lệ.");
    return { role: value.role, content: value.content.trim() };
  });
  if (messages.at(-1)?.role !== "user")
    throw new Error("Tin cuối phải là câu hỏi của khách.");
  return { requestId: body.requestId, messages };
}

// Both the browser and provider use SSE; bound unfinished frames from either peer.
export async function* readSse(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
) {
  const reader = body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      buffer += done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      let end: number;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const lines = frame.split("\n");
        const data = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data)
          yield {
            event:
              lines
                .find((line) => line.startsWith("event:"))
                ?.slice(6)
                .trim() ?? "message",
            data,
          };
      }
      if (buffer.length > 262_144) throw new Error("SSE frame too large");
      if (done) {
        if (buffer.trim()) throw new Error("Incomplete SSE frame");
        return;
      }
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}
