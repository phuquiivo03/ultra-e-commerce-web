"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { SourcingImage } from "@/lib/sourcing/model";

export function SourcingGallery({
  images,
  urls,
}: {
  images: SourcingImage[];
  urls?: string[];
}) {
  const [selected, setSelected] = useState<number | null>(null),
    [failed, setFailed] = useState<Record<string, boolean>>({}),
    [attempt, setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const url = (index: number) =>
    urls?.[index] ?? `/api/sourcing/images/${images[index].id}?v=${attempt}`;
  useEffect(() => {
    if (selected !== null && !dialog.current?.open) dialog.current?.showModal();
    if (selected === null) dialog.current?.close();
  }, [selected]);
  if (!images.length) return null;
  return (
    <div className="sourcing-gallery">
      <div className="sourcing-gallery__grid">
        {images.map((image, index) => (
          <button
            type="button"
            key={image.id}
            onClick={() => setSelected(index)}
            aria-label={`Xem ảnh tham khảo ${index + 1} / ${images.length}`}
          >
            <Image
              src={url(index)}
              alt={`Ảnh tham khảo ${index + 1}`}
              width={112}
              height={112}
              unoptimized
              loading="lazy"
              onError={() => setFailed((p) => ({ ...p, [image.id]: true }))}
            />
            {failed[image.id] ? (
              <small>Nhấn để thử lại</small>
            ) : (
              <Maximize2 size={14} />
            )}
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="sourcing-image-dialog"
        aria-label="Xem ảnh tham khảo"
        onCancel={() => setSelected(null)}
        onClose={() => setSelected(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelected(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight")
            setSelected((i) => (i === null ? 0 : (i + 1) % images.length));
          if (e.key === "ArrowLeft")
            setSelected((i) =>
              i === null ? 0 : (i - 1 + images.length) % images.length,
            );
        }}
      >
        <div className="sourcing-image-dialog__toolbar">
          <span>
            Ảnh {selected === null ? 0 : selected + 1} / {images.length}
          </span>
          <div>
            <button
              type="button"
              onClick={() => {
                setAttempt((n) => n + 1);
                setFailed({});
              }}
            >
              Tải lại ảnh
            </button>
            <button
              type="button"
              aria-label="Đóng ảnh"
              autoFocus
              onClick={() => setSelected(null)}
            >
              <X size={22} />
            </button>
          </div>
        </div>
        {selected !== null ? (
          <div className="sourcing-image-dialog__stage">
            <button
              aria-label="Ảnh trước"
              type="button"
              onClick={() =>
                setSelected((selected - 1 + images.length) % images.length)
              }
            >
              <ChevronLeft />
            </button>
            <Image
              src={url(selected)}
              alt={`Ảnh tham khảo ${selected + 1}, có thể mở ở kích thước gốc`}
              width={images[selected].width}
              height={images[selected].height}
              unoptimized
            />
            <button
              aria-label="Ảnh tiếp theo"
              type="button"
              onClick={() => setSelected((selected + 1) % images.length)}
            >
              <ChevronRight />
            </button>
          </div>
        ) : null}
        {selected !== null ? (
          <a
            className="sourcing-image-original"
            href={url(selected)}
            target="_blank"
            rel="noreferrer"
          >
            Mở ảnh kích thước gốc để phóng to ↗
          </a>
        ) : null}
      </dialog>
    </div>
  );
}
