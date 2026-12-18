import { chatLimits, parseChatRequest } from "@/lib/chat/contract";
import { runChat, type ChatEvent } from "@/lib/chat/provider";
import {
  checkOrigin,
  readJson,
  rateLimit,
  RequestError,
  publicError,
  privateHeaders,
} from "@/lib/server/security";
import {
  createPrivilegedSupabase,
  deploymentEnvironment,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 25;

export async function POST(request: Request) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new Error("CHAT_TIMEOUT")),
    chatLimits.timeoutMs,
  );
  const disconnect = () => controller.abort(new Error("CHAT_CANCELLED"));
  request.signal.addEventListener("abort", disconnect, { once: true });
  if (request.signal.aborted) disconnect();
  const cleanup = () => {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", disconnect);
  };
  const withinDeadline = <T>(promise: PromiseLike<T>): Promise<T> =>
    new Promise((resolve, reject) => {
      const abort = () => reject(controller.signal.reason);
      controller.signal.addEventListener("abort", abort, { once: true });
      Promise.resolve(promise)
        .then(resolve, reject)
        .finally(() => controller.signal.removeEventListener("abort", abort));
      if (controller.signal.aborted) abort();
    });
  let requestId: string | undefined;
  try {
    checkOrigin(request);
    if (process.env.CHAT_ENABLED !== "true" || !process.env.GEMINI_API_KEY)
      throw new RequestError(
        "Trợ lý AI tạm chưa sẵn sàng. Bạn có thể tìm ở trang sản phẩm.",
        503,
        "CHAT_UNAVAILABLE",
      );
    let parsed;
    try {
      parsed = parseChatRequest(
        await withinDeadline(readJson(request, chatLimits.bodyBytes)),
      );
    } catch (error) {
      if (error instanceof RequestError || controller.signal.aborted)
        throw error;
      throw new RequestError(
        "Dữ liệu hội thoại không hợp lệ.",
        400,
        "INVALID_CHAT",
      );
    }
    requestId = parsed.requestId;
    const model = process.env.CHAT_MODEL || "gemini-3.1-flash-lite";
    if (!/^gemini-[a-z0-9.-]{1,80}$/.test(model))
      throw new RequestError("Cấu hình model không hợp lệ.", 503);
    await withinDeadline(rateLimit(request, "chat", chatLimits.perMinute, 60));
    const environment = deploymentEnvironment();
    const day = new Date().toISOString().slice(0, 10);
    const { data, error } = await withinDeadline(
      createPrivilegedSupabase()
        .rpc("consume_rate_limit", {
          p_bucket: `chat:daily:${environment}:${process.env.SUPABASE_EXPECTED_PROJECT_REF ?? "local"}:${day}`,
          p_limit: chatLimits.perDay,
          p_seconds: 86400,
        })
        .abortSignal(controller.signal),
    );
    if (error || !data)
      throw new RequestError(
        "Trợ lý AI tạm hết lượt phục vụ. Vui lòng tìm ở trang sản phẩm hoặc thử lại sau.",
        503,
        error ? "CHAT_QUOTA_UNAVAILABLE" : "CHAT_DAILY_QUOTA",
      );
    controller.signal.throwIfAborted();
    const encoder = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      start(streamController) {
        const emit = (event: ChatEvent, data: unknown) => {
          if (!closed)
            streamController.enqueue(
              encoder.encode(
                `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
              ),
            );
        };
        const started = Date.now();
        emit("status", { message: "Đã nhận câu hỏi…" });
        void withinDeadline(
          runChat({ ...parsed, model, signal: controller.signal, emit }),
        )
          .catch((error: unknown) => {
            const timedOut =
              controller.signal.reason?.message === "CHAT_TIMEOUT";
            const busy =
              error instanceof Error &&
              /^GEMINI_(HTTP|STREAM)_503$/.test(error.message);
            const code = timedOut
              ? "CHAT_TIMEOUT"
              : controller.signal.reason?.message === "CHAT_CANCELLED"
                ? "CHAT_CANCELLED"
                : busy
                  ? "CHAT_PROVIDER_BUSY"
                  : "CHAT_PROVIDER_ERROR";
            console.warn(
              JSON.stringify({
                event: "chat_error",
                requestId,
                model,
                code,
                elapsedMs: Date.now() - started,
                providerCode:
                  error instanceof Error &&
                  /^(GEMINI_|CHAT_)[A-Z_0-9]+$/.test(error.message)
                    ? error.message
                    : undefined,
              }),
            );
            emit("error", {
              code,
              message: timedOut
                ? "Câu trả lời mất quá nhiều thời gian. Vui lòng thử lại hoặc tìm sản phẩm."
                : busy
                  ? "Dịch vụ AI của Google đang quá tải. Vui lòng thử lại sau hoặc tìm sản phẩm."
                  : "Chưa thể hoàn tất câu trả lời. Vui lòng thử lại hoặc tìm sản phẩm.",
            });
          })
          .finally(() => {
            if (!closed) streamController.close();
            closed = true;
            cleanup();
          });
      },
      cancel() {
        closed = true;
        disconnect();
        cleanup();
      },
    });
    return new Response(stream, {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/event-stream; charset=utf-8",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    cleanup();
    const failed =
      controller.signal.aborted &&
      controller.signal.reason?.message === "CHAT_TIMEOUT"
        ? {
            status: 504,
            message: "Trợ lý AI phản hồi quá chậm. Vui lòng thử lại.",
          }
        : publicError(error);
    console.warn(
      JSON.stringify({
        event: "chat_rejected",
        requestId,
        status: failed.status,
      }),
    );
    return Response.json(
      {
        error: failed.message,
        code: error instanceof RequestError ? error.code : "CHAT_UNAVAILABLE",
      },
      { status: failed.status, headers: privateHeaders },
    );
  }
}
