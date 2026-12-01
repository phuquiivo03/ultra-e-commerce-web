"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type KeyboardEventHandler,
} from "react";
import { Icon } from "@/components/ui/icon";

export function CatalogDialog({
  title,
  onClose,
  children,
  className = "",
  returnFocusTo,
  onKeyDown,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  returnFocusTo?: HTMLElement | null;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = returnFocusTo ?? document.activeElement;
    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        // Restore after React removes the modal and the browser completes dialog focus cleanup.
        window.requestAnimationFrame(() => {
          if (previousFocus.isConnected)
            previousFocus.focus({ preventScroll: true });
        });
      }
    };
  }, [returnFocusTo]);
  return (
    <dialog
      ref={ref}
      onKeyDown={onKeyDown}
      aria-labelledby={id}
      className={`catalog-dialog ${className}`}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="catalog-dialog__heading">
        <h2 id={id}>{title}</h2>
        <button
          aria-label={`Đóng ${title.toLocaleLowerCase("vi")}`}
          className="icon-button"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
