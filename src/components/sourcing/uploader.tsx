"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, RotateCcw, X } from "lucide-react";
import { SourcingGallery } from "./gallery";
export type UploadImage = {
  id: string;
  file: File | null;
  size: number;
  preview: string;
  status: "selected" | "uploading" | "ready" | "error";
  progress: number;
  error?: string;
};
export function SourcingImageUploader({
  images,
  onFiles,
  onRemove,
  onRetry,
  disabled,
  error,
}: {
  images: UploadImage[];
  onFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  disabled: boolean;
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null),
    [dragging, setDragging] = useState(false);
  return (
    <div className="sourcing-uploader">
      <p id="sourcing-images-help" className="sourcing-field-help">
        Bạn có thể gửi ảnh linh kiện, sơ đồ mạch hoặc ảnh thông số kỹ thuật.
      </p>
      <input
        ref={input}
        id="sourcing-images"
        aria-label="Hình ảnh tham khảo"
        className="visually-hidden"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled}
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
        tabIndex={-1}
      />
      {images.length < 5 ? (
        <button
          className={`sourcing-dropzone${dragging ? " is-dragging" : ""}${images.length ? " sourcing-dropzone--compact" : ""}`}
          type="button"
          disabled={disabled}
          aria-describedby={`sourcing-images-help${error ? " sourcing-images-error" : ""}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) onFiles(Array.from(e.dataTransfer.files));
          }}
        >
          <span>
            <ImagePlus size={23} />
          </span>
          <strong>
            {images.length ? "Thêm ảnh tham khảo" : "Kéo thả hoặc chọn ảnh"}
          </strong>
          <small>JPG, PNG, WebP · Tối đa 5 ảnh · 5 MB/ảnh</small>
        </button>
      ) : (
        <p className="sourcing-field-help">
          Đã chọn đủ 5 ảnh. Bạn có thể xóa ảnh để chọn ảnh khác.
        </p>
      )}
      {images.length ? (
        <>
          <div className="sourcing-upload-grid">
            {images.map((image, index) => (
              <div className="sourcing-upload-tile" key={image.id}>
                <Image
                  src={image.preview}
                  alt={`Ảnh đã chọn ${index + 1}`}
                  width={112}
                  height={112}
                  unoptimized
                />
                <button
                  className="sourcing-upload-remove"
                  type="button"
                  aria-label={`Xóa ảnh ${index + 1}`}
                  disabled={disabled}
                  onClick={() => onRemove(image.id)}
                >
                  <X size={14} />
                </button>
                <span
                  className={`sourcing-upload-state sourcing-upload-state--${image.status}`}
                  role="status"
                >
                  {image.status === "uploading" ? (
                    <>
                      <LoaderCircle size={12} />
                      {image.progress}%
                    </>
                  ) : image.status === "ready" ? (
                    <>
                      <Check size={12} />
                      Đã tải
                    </>
                  ) : image.status === "error" ? (
                    "Tải chưa thành công"
                  ) : (
                    "Đã chọn"
                  )}
                </span>
                {image.status === "uploading" ? (
                  <progress
                    value={image.progress}
                    max={100}
                    aria-label={`Tiến độ tải ảnh ${index + 1}`}
                  />
                ) : null}
                {image.status === "error" ? (
                  <button
                    className="sourcing-upload-retry"
                    type="button"
                    onClick={() => onRetry(image.id)}
                    disabled={disabled}
                    title={image.error}
                  >
                    <RotateCcw size={12} /> Thử lại
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <details className="sourcing-preview">
            <summary>Xem ảnh lớn ({images.length})</summary>
            <SourcingGallery
              images={images.map((i) => ({
                id: i.id,
                width: 1600,
                height: 1600,
              }))}
              urls={images.map((i) => i.preview)}
            />
          </details>
        </>
      ) : null}
      {error ? (
        <p id="sourcing-images-error" className="sourcing-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
