"use client";
import { useState } from "react";
import { orderStatusLabels } from "@/lib/orders";
import { paymentLabels } from "@/lib/admin/orders/model";
import { Icon } from "@/components/ui/icon";

export async function orderPost<T>(
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/admin/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "same-origin",
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error ?? "Không thể hoàn tất thao tác.");
  return result as T;
}
export function StatusBadge({
  value,
  payment = false,
}: {
  value: string;
  payment?: boolean;
}) {
  return (
    <span className={`oms-badge oms-badge--${value}`}>
      {(payment ? paymentLabels : orderStatusLabels)[value] ?? "Chưa xác định"}
    </span>
  );
}
export function CopyReference({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  return (
    <>
      <button
        type="button"
        className="oms-copy"
        title="Sao chép mã đầy đủ"
        aria-label="Sao chép mã đơn hàng đầy đủ"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setMessage("Đã sao chép mã đơn hàng.");
          } catch {
            setMessage(
              "Không thể sao chép. Vui lòng chọn mã và sao chép thủ công.",
            );
          }
        }}
      >
        <Icon name="copy" size={14} />
      </button>
      <span className="visually-hidden" role="status">
        {message}
      </span>
    </>
  );
}
