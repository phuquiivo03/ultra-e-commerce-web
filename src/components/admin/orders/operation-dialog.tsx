"use client";
import { useEffect, useRef, type ReactNode, type FormEvent } from "react";

export function OperationDialog({
  title,
  children,
  busy,
  error,
  onClose,
  onSubmit,
  confirm = "Xác nhận",
}: {
  title: string;
  children: ReactNode;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (data: FormData) => void;
  confirm?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) onSubmit(new FormData(event.currentTarget));
  }
  return (
    <dialog
      ref={ref}
      className="oms-dialog"
      aria-labelledby="operation-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="operation-dialog-title">{title}</h2>
        {children}
        {error ? (
          <p role="alert" className="oms-error">
            {error}
          </p>
        ) : null}
        <div className="oms-dialog-actions">
          <button
            type="button"
            className="admin-button admin-button--quiet"
            disabled={busy}
            onClick={onClose}
          >
            Đóng
          </button>
          <button type="submit" className="admin-button" disabled={busy}>
            {busy ? "Đang lưu…" : confirm}
          </button>
        </div>
      </form>
    </dialog>
  );
}
