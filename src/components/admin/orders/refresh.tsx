"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
export function OrderRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="admin-button admin-button--quiet"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "Đang tải…" : "Làm mới"}
    </button>
  );
}
