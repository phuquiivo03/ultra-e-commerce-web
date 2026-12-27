"use client";
import Link from "next/link";
import Image from "next/image";
import { useTopLoader } from "nextjs-toploader";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
type Result = { id: string; name: string; href: string; image: string };
type SearchState = {
  query: string;
  status: "loading" | "success" | "error";
  products: Result[];
};
export function SourcingSearchEmptyCTA({ query }: { query: string }) {
  return (
    <>
      <p className="search-empty">
        <Icon name="search" size={18} />
        Không tìm thấy sản phẩm phù hợp
      </p>
      <Link
        className="search-sourcing"
        href={`/sourcing?${new URLSearchParams({ source: "search_empty", q: query.slice(0, 160) })}`}
      >
        <span className="search-sourcing__icon">
          <Icon name="cpu" size={23} />
        </span>
        <span>
          <strong>Không tìm thấy linh kiện bạn cần?</strong>
          <small>Để VOLT Store hỗ trợ bạn tìm nguồn hàng.</small>
          <b>
            Gửi yêu cầu tìm linh kiện <Icon name="arrow-right" size={14} />
          </b>
        </span>
      </Link>
    </>
  );
}
export function HeaderSearch() {
  const { start } = useTopLoader();
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(false),
    [result, setResult] = useState<SearchState | null>(null);
  const root = useRef<HTMLFormElement>(null),
    input = useRef<HTMLInputElement>(null);
  const normalized = query.trim().slice(0, 160),
    visible = open && normalized.length >= 2;
  const current = result?.query === normalized ? result : null;
  useEffect(() => {
    if (normalized.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setResult({ query: normalized, status: "loading", products: [] });
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(normalized)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted)
          setResult({
            query: normalized,
            status: "success",
            products: data.products,
          });
      } catch {
        if (!controller.signal.aborted)
          setResult({ query: normalized, status: "error", products: [] });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalized]);
  return (
    // A document GET resolves query-only searches through the filtered catalog route.
    <form
      action="/products"
      method="get"
      role="search"
      className="search-form search-form--autocomplete"
      ref={root}
      onSubmit={(event) => {
        setOpen(false);
        const target = new URL(event.currentTarget.action);
        target.search = new URLSearchParams({ q: query }).toString();
        if (
          target.pathname + target.search !==
          window.location.pathname + window.location.search
        ) {
          start();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          input.current?.focus();
        }
        if (e.key === "ArrowDown" && e.target === input.current) {
          e.preventDefault();
          root.current
            ?.querySelector<HTMLAnchorElement>(".search-dropdown a")
            ?.focus();
        }
      }}
    >
      <label className="visually-hidden" htmlFor="site-search">
        Tìm sản phẩm
      </label>
      <input
        id="site-search"
        name="q"
        type="search"
        autoComplete="off"
        maxLength={160}
        ref={input}
        placeholder="Tìm linh kiện, mã IC, SKU..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        aria-controls={visible ? "site-search-results" : undefined}
      />
      <button aria-label="Tìm kiếm" type="submit">
        <Icon name="search" size={19} />
      </button>
      {visible ? (
        <div
          id="site-search-results"
          className="search-dropdown"
          role="region"
          aria-label="Gợi ý tìm kiếm"
        >
          {!current || current.status === "loading" ? (
            <p className="search-empty" role="status">
              Đang tìm sản phẩm…
            </p>
          ) : current.status === "error" ? (
            <p className="search-empty" role="status">
              Chưa thể tải gợi ý. Nhấn Tìm kiếm để thử lại.
            </p>
          ) : current.products.length ? (
            <>
              <ul>
                {current.products.map((product) => (
                  <li key={product.id}>
                    <Link href={product.href} onClick={() => setOpen(false)}>
                      {product.image ? (
                        <Image
                          src={product.image}
                          alt=""
                          width={40}
                          height={40}
                        />
                      ) : (
                        <Icon name="cpu" />
                      )}
                      <span>{product.name}</span>
                      <Icon name="arrow-right" size={14} />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                className="search-view-all"
                href={`/products?q=${encodeURIComponent(normalized)}`}
                onClick={() => setOpen(false)}
              >
                Xem tất cả kết quả <Icon name="arrow-right" size={14} />
              </Link>
            </>
          ) : (
            <div onClick={() => setOpen(false)}>
              <SourcingSearchEmptyCTA query={normalized} />
            </div>
          )}
        </div>
      ) : null}
    </form>
  );
}
