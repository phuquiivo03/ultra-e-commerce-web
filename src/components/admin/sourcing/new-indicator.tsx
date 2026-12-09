"use client";
import { useEffect, useState } from "react";
export function SourcingNewIndicator({ initial }: { initial: number | null }) {
  const [count, setCount] = useState(initial);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/admin/sourcing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "count" }),
          signal: controller.signal,
          cache: "no-store",
        });
        if (response.ok) {
          const data = await response.json();
          if (active) setCount(data.newCount);
        }
      } catch {
        /* Preserve the last confirmed aggregate during a transient failure. */
      }
    }
    const timer = setInterval(() => void refresh(), 60000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return count ? (
    <b
      className="admin-nav__sourcing-count"
      aria-label={`${count} yêu cầu mới`}
    >
      {count > 99 ? "99+" : count}
    </b>
  ) : null;
}
