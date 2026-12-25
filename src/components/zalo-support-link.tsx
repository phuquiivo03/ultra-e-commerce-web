"use client";

import { X } from "lucide-react";
import Image from "next/image";
import {
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { encode } from "uqr";
import { useStorefront } from "@/components/storefront-interactions";

function isMobileDevice() {
  // iPadOS can report a desktop Safari user agent.
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

export function ShopZaloSupportLink({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { zaloUrl } = useStorefront();
  return zaloUrl ? (
    <ZaloSupportLink href={zaloUrl} className={className}>
      {children}
    </ZaloSupportLink>
  ) : null;
}

export function ZaloSupportLink({
  href,
  className,
  target,
  rel,
  children,
}: {
  href: string;
  className?: string;
  target?: "_blank";
  rel?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [qr, setQr] = useState<{ href: string; size: number; path: string }>();

  function openSupport(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      isMobileDevice()
    ) {
      return;
    }

    if (typeof globalThis.HTMLDialogElement?.prototype.showModal !== "function") return;

    const { size, data } = encode(href, { border: 4 });
    const modules = data.flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
    );
    event.preventDefault();
    flushSync(() => setQr({ href, size, path: modules.join("") }));
    dialogRef.current?.showModal();
  }

  return (
    <>
      <a
        href={href}
        className={className}
        target={target}
        rel={rel}
        onClick={openSupport}
      >
        {children}
      </a>
      {qr?.href === href
        ? createPortal(
            <dialog
              ref={dialogRef}
              className="zalo-support-dialog"
              aria-labelledby={titleId}
              onClose={() => setQr(undefined)}
              onClick={(event) => {
                if (event.target === event.currentTarget)
                  event.currentTarget.close();
              }}
            >
              <div className="zalo-support-dialog__content">
                <button
                  type="button"
                  className="zalo-support-dialog__close"
                  aria-label="Đóng"
                  onClick={() => dialogRef.current?.close()}
                >
                  <X size={20} aria-hidden="true" />
                </button>
                <h2 id={titleId}>Liên hệ qua Zalo</h2>
                <p>Quét mã QR bằng điện thoại để liên hệ với VOLT Store.</p>
                <Image src="/zalo-support-qr.png" alt="" width={200} height={200} />
                <a
                  className="button button--primary"
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Mở Zalo
                </a>
              </div>
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
