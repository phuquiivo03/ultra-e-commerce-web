"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import {
  chatLimits,
  readSse,
  type ChatMessage,
  type ChatSource,
} from "@/lib/chat/contract";
import styles from "./chat.module.css";

type Message = ChatMessage & { sources?: ChatSource[] };
const price = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
const visibleText = (value: string) =>
  value.replace(/\[\[[^\[\]\n]*\]\]/g, "").replace(/\[\[[^\[\]\n]*$/, "");

export default function ChatPanel({
  open,
  onClose,
  returnFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (open && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages, status, open]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const history = messages
      .filter((m) => !!m.content.trim())
      .slice(-(chatLimits.messages - 2));
    const outgoing: ChatMessage[] = [
      ...history.map(({ role, content }) => ({
        role,
        content: content.slice(0, chatLimits.messageCharacters),
      })),
      { role: "user", content: question },
    ];
    // Leave room for JSON escaping and multibyte Vietnamese within the API body limit.
    const requestId = crypto.randomUUID();
    while (
      new TextEncoder().encode(
        JSON.stringify({ requestId, messages: outgoing }),
      ).length > chatLimits.bodyBytes &&
      outgoing.length > 1
    ) {
      outgoing.shift();
      while (outgoing[0]?.role === "assistant") outgoing.shift();
    }
    setBusy(true);
    setError("");
    setStatus("Đang gửi câu hỏi…");
    setMessages([
      ...history,
      { role: "user", content: question },
      { role: "assistant", content: "" },
    ]);
    let completed = false;
    let streamError = "";
    try {
      const response = await Promise.race([
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestId, messages: outgoing }),
          signal: controller.signal,
        }),
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener(
            "abort",
            () => reject(controller.signal.reason),
            { once: true },
          ),
        ),
      ]);
      if (!response.ok) {
        const result = await response.json();
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : "Chưa thể gửi câu hỏi.",
        );
      }
      if (!response.body) throw new Error("Không nhận được câu trả lời.");
      for await (const frame of readSse(response.body, controller.signal)) {
        const data = JSON.parse(frame.data);
        if (frame.event === "status") setStatus(data.message);
        if (frame.event === "delta" && typeof data.text === "string") {
          setMessages((previous) =>
            previous.map((message, index) =>
              index === previous.length - 1
                ? { ...message, content: message.content + data.text }
                : message,
            ),
          );
        }
        if (frame.event === "sources" && Array.isArray(data.sources)) {
          setMessages((previous) =>
            previous.map((message, index) =>
              index === previous.length - 1
                ? { ...message, sources: data.sources }
                : message,
            ),
          );
        }
        if (frame.event === "done") {
          if (data.requestId !== requestId)
            throw new Error("Phản hồi không khớp câu hỏi.");
          completed = true;
          setStatus(
            data.status === "limited"
              ? "Đã đạt giới hạn câu trả lời. Bạn có thể hỏi tiếp."
              : "Đã trả lời.",
          );
          break;
        }
        if (frame.event === "error") {
          streamError = data.message || "Trợ lý tạm gián đoạn.";
          break;
        }
      }
      if (!completed)
        throw new Error(
          streamError || "Kết nối bị gián đoạn. Vui lòng gửi lại câu hỏi.",
        );
      setDraft("");
    } catch (failure) {
      setError(
        controller.signal.aborted
          ? "Đã dừng trả lời. Câu hỏi vẫn được giữ để gửi lại."
          : failure instanceof Error
            ? failure.message
            : "Chưa thể hoàn tất câu trả lời.",
      );
      setStatus("");
      // An interrupted answer is never trusted as history on the next request.
      setMessages((previous) => previous.slice(0, -2));
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  if (!open) return null;
  return (
    <CatalogDialog
      title="Trợ lý VOLT Store"
      onClose={onClose}
      returnFocusTo={returnFocusTo.current}
      className={styles.panel}
    >
      <p className={styles.notice}>
        Câu hỏi được xử lý bởi AI của Google. Tránh nhập thông tin cá nhân nhạy
        cảm. Giá và tồn kho là tham khảo; checkout xác nhận cuối cùng.
      </p>
      <div
        className={styles.messages}
        ref={scroll}
        role="region"
        aria-label="Hội thoại"
        tabIndex={0}
      >
        {!messages.length ? (
          <p>
            Bạn cần tìm linh kiện, so sánh sản phẩm hay tham khảo một dự án?
          </p>
        ) : null}
        {messages.map((message, index) => (
          <div
            key={index}
            className={message.role === "user" ? styles.user : styles.assistant}
          >
            <strong>{message.role === "user" ? "Bạn" : "VOLT AI"}</strong>
            <p className={styles.text}>
              {message.role === "assistant"
                ? visibleText(message.content)
                : message.content}
            </p>
            {message.sources?.length ? (
              <ul className={styles.sources}>
                {message.sources.map((source) => (
                  <li key={source.id}>
                    <Link
                      href={source.href}
                      onClick={onClose}
                      className={styles.source}
                    >
                      {source.image ? (
                        <Image
                          src={source.image}
                          alt={source.name}
                          width={52}
                          height={52}
                          unoptimized
                        />
                      ) : null}
                      <span>
                        <strong>{source.name}</strong>
                        {source.price !== undefined ? (
                          <span>
                            {price(source.price)}
                            {source.priceMax !== undefined &&
                            source.priceMax > source.price
                              ? ` – ${price(source.priceMax)}`
                              : ""}
                          </span>
                        ) : null}
                        {source.availability ? (
                          <small>
                            {source.availability === "in-stock"
                              ? "Có hàng tham khảo"
                              : "Tạm hết hàng"}
                          </small>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
      <div role="status" aria-live="polite" className={styles.status}>
        {status}
      </div>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}{" "}
          <Link href="/products" onClick={onClose}>
            Tìm sản phẩm
          </Link>
        </p>
      ) : null}
      <form onSubmit={send} className={styles.form}>
        <label htmlFor="volt-chat-question">Câu hỏi của bạn</label>
        <textarea
          id="volt-chat-question"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={chatLimits.messageCharacters}
          disabled={busy}
          rows={2}
          placeholder="Ví dụ: Tìm board ESP32 dưới 200.000 đồng"
        />
        <div className={styles.actions}>
          <Link href="/products" onClick={onClose}>
            Tìm sản phẩm
          </Link>
          {busy ? (
            <button
              type="button"
              onClick={(event) => {
                // Aborting can replace this button with submit before the click default runs.
                event.preventDefault();
                active.current?.abort();
              }}
            >
              Dừng
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim()}>
              {error ? "Gửi lại" : "Gửi câu hỏi"}
            </button>
          )}
        </div>
      </form>
    </CatalogDialog>
  );
}
