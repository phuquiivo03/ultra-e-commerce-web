"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { startFireworks } from "./fireworks";
import styles from "./grand-opening.module.css";

export default function GrandOpeningPopup({
  onClose,
}: {
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const canvas = canvasRef.current;
    if (!dialog || !canvas) return;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    if (scrollbarWidth > 0) {
      const padding =
        parseFloat(getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${padding + scrollbarWidth}px`;
    }
    document.body.style.overflow = "hidden";
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    const stopFireworks = startFireworks(canvas);

    return () => {
      stopFireworks();
      dialog.close();
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Chào mừng khai trương VOLT Shop"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <canvas ref={canvasRef} className={styles.fireworks} aria-hidden="true" />
      <div className={styles.banner}>
        {/* <button
          ref={closeRef}
          className={styles.close}
          type="button"
          aria-label="Đóng thông báo khai trương"
          onClick={onClose}
        >
          <X size={24} aria-hidden="true" />
        </button> */}
        <Image
          className={styles.image}
          src="/banners/volt-banner-khaitruong.png"
          width={1536}
          height={1024}
          sizes="(max-width: 940px) calc(100vw - 40px), 900px"
          loading="eager"
          alt="VOLT Shop tưng bừng khai trương. Giảm giá 10% áp dụng cho tất cả các mặt hàng tại VOLT Shop."
        />
      </div>
    </dialog>
  );
}
