"use client";
import { useState } from "react";
import { orderStatusLabels } from "@/lib/orders";
import { paymentLabels } from "@/lib/admin/orders/model";
import { Icon } from "@/components/ui/icon";
import { invalidateAdminCache } from "@/lib/admin/cache-events";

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
  if (!response.ok) {
    if (response.status === 401 || response.status === 403)
      invalidateAdminCache("order-capabilities");
    throw new Error(result.error ?? "Không thể hoàn tất thao tác.", {
      cause: response.status,
    });
  }
  const action = (body as { action?: unknown })?.action;
  if (typeof action === "string" && !["list", "history", "email_history", "capabilities", "store_catalog"].includes(action)) {
    invalidateAdminCache("orders");
  }
  if (action === "create_store") invalidateAdminCache("products");
  return result as T;
}
export function StatusBadge({
  value,
  payment = false,
  compact = false,
}: {
  value: string;
  payment?: boolean;
  compact?: boolean;
}) {
  const labels = payment ? paymentLabels : orderStatusLabels;
  return (
    <span
      className={`oms-badge oms-badge--${value}${compact ? " oms-badge--compact" : ""}`}
    >
      {Object.hasOwn(labels, value) ? labels[value] : "Chưa xác định"}
    </span>
  );
}
export function PaymentStatusIndicator({ value }: { value: string }) {
  const known = Object.hasOwn(paymentLabels, value);
  const tone = known ? value : "unknown";
  return (
    <span className={`oms-payment-status oms-payment-status--${tone}`}>
      <span className="oms-payment-status__dot" aria-hidden="true" />
      {known ? paymentLabels[value] : "Chưa xác định"}
    </span>
  );
}

export async function copyOrderReference(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    return "Đã sao chép mã đơn hàng.";
  } catch {
    return "Không thể sao chép. Vui lòng chọn mã và sao chép thủ công.";
  }
}

export function shortOrderReference(code: string) {
  return code.length > 20 ? `${code.slice(0, 9)}…${code.slice(-6)}` : code;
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
        onClick={async (event) => {
          event.stopPropagation();
          setMessage(await copyOrderReference(code));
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
