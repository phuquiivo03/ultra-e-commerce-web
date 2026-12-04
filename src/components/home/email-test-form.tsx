"use client";

import { useRef, useState, type FormEvent } from "react";
import styles from "./email-test-form.module.css";

export function EmailTestForm() {
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const email = String(
      new FormData(event.currentTarget).get("email") ?? "",
    ).trim();
    sending.current = true;
    setPending(true);
    setNotice(null);

    try {
      const response = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(25_000),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ?? "Chưa gửi được email. Vui lòng thử lại.",
        );
      setNotice({
        tone: "success",
        message:
          "Đã gửi email thử nghiệm. Hãy kiểm tra hộp thư đến và mục thư rác.",
      });
    } catch (error) {
      setNotice({
        tone: "error",
        message:
          error instanceof Error && error.name === "Error"
            ? error.message
            : "Không thể kết nối để gửi email. Vui lòng thử lại.",
      });
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <section
      className={`${styles.panel} container`}
      aria-labelledby="email-test-title"
    >
      <div className={styles.copy}>
        <h2 id="email-test-title">Gửi thử email</h2>
        <p>Nhập email của bạn để kiểm tra tính năng gửi mail.</p>
      </div>
      <form className={styles.form} onSubmit={submit} aria-busy={pending}>
        <label className="visually-hidden" htmlFor="test-recipient-email">
          Email nhận thử nghiệm
        </label>
        <div className={styles.fields}>
          <input
            id="test-recipient-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Email nhận thử nghiệm"
            maxLength={254}
            required
            disabled={pending}
            aria-describedby="email-test-hint"
            onChange={() => setNotice(null)}
          />
          <button
            className="button button--primary"
            type="submit"
            disabled={pending}
          >
            {pending ? "Đang gửi…" : "Gửi thử"}
          </button>
        </div>
        <p id="email-test-hint" className={styles.hint}>
          Khi dùng địa chỉ gửi onboarding@resend.dev, hãy nhập email của tài
          khoản Resend.
        </p>
        {notice ? (
          <p
            className={styles.notice}
            role={notice.tone === "error" ? "alert" : "status"}
          >
            {notice.message}
          </p>
        ) : null}
      </form>
    </section>
  );
}
