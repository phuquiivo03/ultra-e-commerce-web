"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CategoryNode } from "@/data/category-tree";
import { Icon } from "@/components/ui/icon";

export function CategoryDrawer({
  categories,
  id,
  open,
  onClose,
}: {
  categories: CategoryNode[];
  id: string;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [path, setPath] = useState<CategoryNode[]>([]);
  const current = path[path.length - 1];
  const items = current?.children ?? categories;

  useEffect(() => {
    if (!open) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [open]);

  function changeLevel(next: CategoryNode[]) {
    setPath(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <dialog
      aria-labelledby={`${id}-heading`}
      className="category-drawer"
      id={id}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            onClose();
        }
      }}
      onClose={() => {
        setPath([]);
        onClose();
      }}
      ref={dialog}
    >
      <div className="category-drawer__heading">
        {path.length ? (
          <button
            aria-label="Quay lại danh mục trước"
            className="icon-button"
            onClick={() => changeLevel(path.slice(0, -1))}
            type="button"
          >
            <Icon
              className="category-drawer__back"
              name="arrow-right"
              size={18}
            />
          </button>
        ) : null}
        <h2 id={`${id}-heading`} ref={heading} tabIndex={-1}>
          {current?.name ?? "Danh mục sản phẩm"}
        </h2>
        <button
          aria-label="Đóng danh mục"
          className="icon-button"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" />
        </button>
      </div>
      <nav
        aria-label={
          current ? `Danh mục con: ${current.name}` : "Danh mục sản phẩm"
        }
      >
        <Link
          prefetch={false}
          className="category-drawer__all"
          href={current?.href ?? "/#danh-muc"}
          onNavigate={onClose}
        >
          Xem tất cả{current ? ` ${current.name}` : " danh mục"}
          <Icon name="arrow-right" size={16} />
        </Link>
        {!current ? <Link className="category-drawer__all" href="/sourcing?source=navigation" onNavigate={onClose}><Icon name="cpu" size={19} /> Tìm linh kiện <Icon name="arrow-right" size={16} /></Link> : null}
        <ul className="category-drawer__items">
          {items.map((category) => (
            <li key={category.id}>
              {category.children?.length ? (
                <button
                  className="category-drawer__item"
                  onClick={() => changeLevel([...path, category])}
                  type="button"
                >
                  {category.icon ? (
                    <Icon name={category.icon} size={19} />
                  ) : null}
                  <span>{category.name}</span>
                  <Icon name="chevron-right" size={17} />
                </button>
              ) : (
                <Link
                  prefetch={false}
                  className="category-drawer__item"
                  href={category.href}
                  onNavigate={onClose}
                >
                  {category.icon ? (
                    <Icon name={category.icon} size={19} />
                  ) : null}
                  <span>{category.name}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </dialog>
  );
}
