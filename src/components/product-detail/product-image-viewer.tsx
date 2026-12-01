"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import { Icon } from "@/components/ui/icon";
import type { ProductImage } from "@/data/product-detail/types";

export default function ProductImageViewer({
  images,
  initialIndex,
  onClose,
  returnFocusTo,
}: {
  images: ProductImage[];
  initialIndex: number;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const touchStart = useRef<number | null>(null);
  const current = images[index];
  function move(direction: number) {
    setIndex((value) => (value + direction + images.length) % images.length);
    setZoom(1);
  }
  return (
    <CatalogDialog
      title="Xem ảnh sản phẩm"
      className="pdp-viewer"
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          move(1);
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          move(-1);
        }
        if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          setZoom((value) => Math.min(3, value + 0.5));
        }
        if (event.key === "-") {
          event.preventDefault();
          setZoom((value) => Math.max(1, value - 0.5));
        }
      }}
    >
      <div>
        <div className="pdp-viewer__toolbar">
          <button
            className="button pdp-secondary"
            aria-label="Ảnh trước"
            disabled={images.length < 2}
            type="button"
            onClick={() => move(-1)}
          >
            ←
          </button>
          <span aria-live="polite">
            {index + 1} / {images.length}
          </span>
          <button
            className="button pdp-secondary"
            aria-label="Ảnh tiếp theo"
            disabled={images.length < 2}
            type="button"
            onClick={() => move(1)}
          >
            →
          </button>
          <button
            className="icon-button"
            aria-label="Thu nhỏ"
            type="button"
            disabled={zoom <= 1}
            onClick={() => setZoom((value) => value - 0.5)}
          >
            <Icon name="minus" />
          </button>
          <output aria-live="polite">{Math.round(zoom * 100)}%</output>
          <button
            className="icon-button"
            aria-label="Phóng to"
            type="button"
            disabled={zoom >= 3}
            onClick={() => setZoom((value) => value + 0.5)}
          >
            <Icon name="plus" />
          </button>
        </div>
        <div
          className="pdp-viewer__canvas"
          tabIndex={0}
          aria-label="Ảnh phóng lớn, có thể cuộn khi phóng to"
          onTouchStart={(event) => {
            touchStart.current = event.touches[0].clientX;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            if (
              zoom === 1 &&
              start !== null &&
              Math.abs(event.changedTouches[0].clientX - start) > 60
            )
              move(event.changedTouches[0].clientX < start ? 1 : -1);
            touchStart.current = null;
          }}
        >
          <Image
            src={current.src}
            alt={current.alt}
            width={1000}
            height={650}
            sizes="100vw"
            unoptimized={current.diagram}
            style={{ width: `${zoom * 100}%` }}
          />
        </div>
        <p className="pdp-viewer__caption">{current.caption}</p>
        <p className="pdp-muted pdp-viewer__caption">
          ← → chuyển ảnh · + / − phóng ảnh · Esc đóng. Vuốt để chuyển ảnh khi ở
          100%.
        </p>
      </div>
    </CatalogDialog>
  );
}
