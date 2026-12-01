"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { Product } from "@/data/storefront";
import { ProductCard } from "@/components/product-card";
const key = "machmo.recent.v1";
function snapshot() {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("machmo-recent", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("machmo-recent", callback);
  };
}
function parse(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === "string")
          .slice(0, 8)
      : [];
  } catch {
    return [];
  }
}
export function RecentlyViewedProducts({
  currentId,
  products,
}: {
  currentId: string;
  products: Product[];
}) {
  const stored = useSyncExternalStore(subscribe, snapshot, () => "[]");
  useEffect(() => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify(
          [
            currentId,
            ...parse(snapshot()).filter((id) => id !== currentId),
          ].slice(0, 8),
        ),
      );
      window.dispatchEvent(new Event("machmo-recent"));
    } catch {
      /* Storage is optional in private browsing. */
    }
  }, [currentId]);
  const items = [...new Set(parse(stored))]
    .filter((id) => id !== currentId)
    .flatMap((id) => {
      const product = products.find((item) => item.id === id);
      return product ? [product] : [];
    })
    .slice(0, 4);
  return items.length ? (
    <section className="pdp-related" aria-labelledby="recent-title">
      <div className="pdp-heading-row">
        <h2 id="recent-title">Sản phẩm đã xem</h2>
        <span className="pdp-muted">Lưu trên trình duyệt của bạn</span>
      </div>
      <div className="pdp-product-grid">
        {items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  ) : null;
}
