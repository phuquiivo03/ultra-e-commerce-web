"use client";
import { useState } from "react";
export function CopyButton({
  text,
  label = "Sao chép",
}: {
  text: string;
  label?: string;
}) {
  const [message, setMessage] = useState("");
  return (
    <span className="pdp-copy">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setMessage("Đã sao chép");
          } catch {
            setMessage(
              "Không thể sao chép. Vui lòng chọn và sao chép thủ công.",
            );
          }
        }}
      >
        {label}
      </button>
      <span className="visually-hidden" role="status">
        {message}
      </span>
      {message === "Đã sao chép" ? <small aria-hidden="true"> ✓</small> : null}
    </span>
  );
}
