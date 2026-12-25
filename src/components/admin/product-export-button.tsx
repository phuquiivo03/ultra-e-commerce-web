"use client";

import { useState, useTransition } from "react";

export function ProductExportButton() {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ url: string; rowCount: number } | null>(null);
  const [error, setError] = useState("");

  function exportProducts() {
    setError("");
    setResult(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/products/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setResult(data);
      } catch (error) {
        setError(error instanceof Error && error.message ? error.message : "Không thể xuất sản phẩm.");
      }
    });
  }

  return (
    <div>
      <button type="button" className="admin-button admin-button--quiet" disabled={pending} onClick={exportProducts}>
        {pending ? "Đang xuất…" : "Xuất tất cả sang Google Sheets"}
      </button>
      {error ? <p role="alert">{error}</p> : null}
      {result ? (
        <p role="status">
          Đã xuất {result.rowCount.toLocaleString("vi-VN")} dòng.{" "}
          <a className="admin-filter-reset" href={result.url} target="_blank" rel="noopener noreferrer">Mở Google Sheets</a>
        </p>
      ) : null}
    </div>
  );
}
