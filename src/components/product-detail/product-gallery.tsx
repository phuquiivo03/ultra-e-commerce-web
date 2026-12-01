"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useState } from "react";
import { ProductIllustration } from "@/components/product-illustration";
import { Icon } from "@/components/ui/icon";
import type { ProductArt } from "@/data/storefront";
import type { ProductImage } from "@/data/product-detail/types";
const ProductImageViewer = dynamic(() => import("./product-image-viewer"));
export function ProductGallery({
  images,
  name,
  art,
}: {
  images: ProductImage[];
  name: string;
  art: ProductArt;
}) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<HTMLButtonElement | null>(null);
  const start = useRef<number | null>(null);
  if (!images.length)
    return (
      <div className="pdp-gallery pdp-gallery--empty">
        <ProductIllustration
          art={art}
          placeholder
          label={`Ảnh đang cập nhật: ${name}`}
        />
        <p className="pdp-muted">Ảnh sản phẩm đang được cập nhật.</p>
      </div>
    );
  const image = images[index] ?? images[0];
  return (
    <div className="pdp-gallery">
      <button
        className="pdp-gallery__main"
        aria-label={`Phóng lớn: ${image.caption}`}
        type="button"
        onClick={(event) => setViewer(event.currentTarget)}
        onTouchStart={(event) => {
          start.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          if (
            start.current !== null &&
            Math.abs(event.changedTouches[0].clientX - start.current) > 60
          ) {
            setIndex(
              (value) =>
                (value +
                  (event.changedTouches[0].clientX < start.current! ? 1 : -1) +
                  images.length) %
                images.length,
            );
            event.preventDefault();
          }
          start.current = null;
        }}
      >
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes="(max-width: 767px) 92vw, 43vw"
          priority={index === 0}
          unoptimized={image.diagram}
        />
        <span className="pdp-gallery__zoom">
          <Icon name="search" size={15} /> Phóng lớn
        </span>
      </button>
      <div className="pdp-gallery__thumbnails" aria-label="Chọn ảnh sản phẩm">
        {images.map((item, i) => (
          <button
            type="button"
            key={item.src}
            aria-label={item.caption}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
            className={i === index ? "is-selected" : ""}
          >
            <Image
              src={item.src}
              alt=""
              width={70}
              height={58}
              unoptimized={item.diagram}
            />
          </button>
        ))}
        <span className="pdp-muted">
          {index + 1} / {images.length}
        </span>
      </div>
      <p className="pdp-gallery__caption pdp-muted">{image.caption}</p>
      {viewer ? (
        <ProductImageViewer
          images={images}
          initialIndex={index}
          onClose={() => setViewer(null)}
          returnFocusTo={viewer}
        />
      ) : null}
    </div>
  );
}
export function TechnicalDiagrams({ diagrams }: { diagrams: ProductImage[] }) {
  const [selected, setSelected] = useState<{
    index: number;
    trigger: HTMLButtonElement;
  } | null>(null);
  return (
    <>
      <div className="pdp-diagrams">
        {diagrams.map((image, index) => (
          <figure key={image.src}>
            <button
              type="button"
              onClick={(event) =>
                setSelected({ index, trigger: event.currentTarget })
              }
              aria-label={`Phóng lớn: ${image.caption}`}
            >
              <Image
                src={image.src}
                alt={image.alt}
                width={1000}
                height={520}
                sizes="(max-width: 767px) 92vw, 66vw"
                unoptimized
              />
            </button>
            <figcaption>
              {image.caption}{" "}
              <a href={image.src} download>
                Tải SVG
              </a>
            </figcaption>
          </figure>
        ))}
      </div>
      {selected !== null ? (
        <ProductImageViewer
          images={diagrams}
          initialIndex={selected.index}
          onClose={() => setSelected(null)}
          returnFocusTo={selected.trigger}
        />
      ) : null}
    </>
  );
}
