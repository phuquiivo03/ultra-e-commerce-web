"use client";

import { ShopZaloSupportLink } from "@/components/zalo-support-link";
import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { CategoryNode } from "@/data/category-tree";
import { isAimingAtPanel } from "@/components/category-menu-aim";
import { Icon } from "@/components/ui/icon";

type Props = {
  categories: CategoryNode[];
  enabled: boolean;
  id?: string;
  overlay?: boolean;
  onClose?: (restoreFocus?: boolean) => void;
};

const allCategories = Symbol();
type ActiveCategory = string | typeof allCategories | null;

export function DesktopCategoryMenu({
  categories,
  enabled,
  id,
  overlay = false,
  onClose,
}: Props) {
  const [activeId, setActiveId] = useState<ActiveCategory>(null);
  const root = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const allButton = useRef<HTMLButtonElement>(null);
  const active = useRef<ActiveCategory>(null);
  const hovered = useRef<string | null>(null);
  const history = useRef<{ x: number; y: number; time: number }[]>([]);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const instanceId = useId();
  const flyoutId = `${instanceId}-flyout`;
  const selected = categories.find((category) => category.id === activeId);
  const visible = selected && selected.children?.length ? selected : null;
  const showAll = activeId === allCategories;
  const groups = showAll ? categories : visible?.children;

  function cancelOpen() {
    clearTimeout(openTimer.current);
    openTimer.current = undefined;
  }
  function cancelClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  }
  function cancelTimers() {
    cancelOpen();
    cancelClose();
  }
  function activate(categoryId: ActiveCategory) {
    active.current = categoryId;
    setActiveId(categoryId);
  }
  function findParent(categoryId: Exclude<ActiveCategory, null>) {
    if (categoryId === allCategories) return allButton.current;
    return Array.from(
      root.current?.querySelectorAll<HTMLAnchorElement>(
        "[data-category-link]",
      ) ?? [],
    ).find((link) => link.dataset.categoryLink === categoryId);
  }
  function close(restoreFocus = false) {
    cancelTimers();
    const current = active.current;
    hovered.current = null;
    activate(null);
    if (onClose) onClose(restoreFocus);
    else if (restoreFocus && current) findParent(current)?.focus();
  }
  function recordPointer(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    const now = event.timeStamp;
    history.current = [
      ...history.current.filter((point) => now - point.time < 300),
      { x: event.clientX, y: event.clientY, time: now },
    ].slice(-12);
  }
  function queueCategory(category: CategoryNode, event: PointerEvent) {
    if (!enabled || event.pointerType !== "mouse") return;
    recordPointer(event);
    cancelTimers();
    hovered.current = category.id;
    if (active.current === category.id) return;
    const started = event.timeStamp;
    const panelBounds = panel.current?.getBoundingClientRect();
    const aimingAtEntry =
      panelBounds && isAimingAtPanel(history.current, panelBounds, started);
    const attempt = () => {
      if (hovered.current !== category.id) return;
      const bounds = panel.current?.getBoundingClientRect();
      if (
        bounds &&
        performance.now() - started < 800 &&
        isAimingAtPanel(history.current, bounds, performance.now())
      ) {
        openTimer.current = setTimeout(attempt, 300);
      } else {
        openTimer.current = undefined;
        activate(category.id);
      }
    };
    openTimer.current = setTimeout(attempt, aimingAtEntry ? 300 : 180);
  }
  function openPanel(categoryId: Exclude<ActiveCategory, null>) {
    cancelTimers();
    hovered.current = null;
    activate(categoryId);
  }
  function openAndFocusPanel(categoryId: Exclude<ActiveCategory, null>) {
    openPanel(categoryId);
    requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLAnchorElement>("a")?.focus(),
    );
  }
  function parentKeys(event: KeyboardEvent, category: CategoryNode) {
    if (event.key === "ArrowRight" && category.children?.length) {
      event.preventDefault();
      openAndFocusPanel(category.id);
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      cancelTimers();
      const links = Array.from(
        root.current?.querySelectorAll<HTMLAnchorElement>(
          "[data-category-link]",
        ) ?? [],
      );
      const current = links.findIndex(
        (link) => link.dataset.categoryLink === category.id,
      );
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? links.length - 1
            : (current + (event.key === "ArrowDown" ? 1 : -1) + links.length) %
              links.length;
      links[next]?.focus();
    }
  }

  const escapeHoverMenu = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      (active.current !== null || openTimer.current !== undefined)
    ) {
      event.preventDefault();
      close(Boolean(root.current?.contains(document.activeElement)));
    }
  });

  useEffect(() => {
    document.addEventListener("keydown", escapeHoverMenu);
    return () => {
      document.removeEventListener("keydown", escapeHoverMenu);
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    };
  }, []);

  return (
    <nav
      aria-label="Danh mục sản phẩm"
      className={`category-navigation__desktop${overlay ? " category-navigation__desktop--overlay" : ""}`}
      id={id}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      }}
      onPointerEnter={cancelClose}
      onPointerLeave={(event) => {
        if (!enabled || event.pointerType !== "mouse") return;
        cancelTimers();
        hovered.current = null;
        closeTimer.current = setTimeout(() => {
          close(Boolean(root.current?.contains(document.activeElement)));
        }, 300);
      }}
      onPointerMove={recordPointer}
      ref={root}
    >
      <ul className="category-navigation__parents">
        {categories.slice(0, 6).map((category) => {
          const hasChildren = Boolean(category.children?.length);
          const expanded = hasChildren && activeId === category.id;
          return (
            <li
              className={`category-navigation__row${activeId === category.id ? " is-active" : ""}`}
              key={category.id}
              onPointerEnter={(event) => queueCategory(category, event)}
            >
              <Link
                prefetch={false}
                className="category-menu__item"
                data-category-link={category.id}
                href={category.href}
                onFocus={() => {
                  cancelTimers();
                  if (active.current !== category.id) activate(null);
                }}
                onKeyDown={(event) => parentKeys(event, category)}
                onNavigate={() => close()}
              >
                {category.icon ? <Icon name={category.icon} size={18} /> : null}
                <span>{category.name}</span>
              </Link>
              {hasChildren ? (
                <button
                  aria-controls={expanded ? flyoutId : undefined}
                  aria-expanded={expanded}
                  aria-label={`Danh mục con: ${category.name}`}
                  className="category-navigation__expand"
                  onClick={() => {
                    if (expanded) {
                      cancelTimers();
                      activate(null);
                    } else openAndFocusPanel(category.id);
                  }}
                  onKeyDown={(event) => parentKeys(event, category)}
                  type="button"
                >
                  <Icon name="chevron-right" size={15} />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {categories.length > 0 ? (
        <button
          aria-controls={showAll ? flyoutId : undefined}
          aria-expanded={showAll}
          className="category-menu__all"
          onClick={() => openAndFocusPanel(allCategories)}
          onPointerEnter={(event) => {
            if (enabled && event.pointerType === "mouse") {
              openPanel(allCategories);
            }
          }}
          ref={allButton}
          type="button"
        >
          Xem tất cả danh mục <Icon name="arrow-right" size={15} />
        </button>
      ) : null}
      {groups ? (
        <div
          aria-labelledby={`${flyoutId}-title`}
          className="category-flyout"
          id={flyoutId}
          key={visible?.id ?? flyoutId}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              cancelTimers();
              activate(null);
              findParent(visible?.id ?? allCategories)?.focus();
            }
          }}
          onPointerEnter={() => {
            cancelTimers();
            hovered.current = null;
          }}
          ref={panel}
          role="region"
        >
          <div className="category-flyout__heading">
            <h2 id={`${flyoutId}-title`}>{visible?.name ?? "Tất cả danh mục"}</h2>
            {visible ? (
              <Link
                prefetch={false}
                className="text-link"
                href={visible.href}
                onNavigate={() => close()}
              >
                Xem tất cả <Icon name="arrow-right" size={16} />
              </Link>
            ) : null}
          </div>
          <div className="category-flyout__columns">
            {groups.map((child) => (
              <div className="category-flyout__group" key={child.id}>
                <h3>
                  <Link
                    prefetch={false}
                    href={child.href}
                    onNavigate={() => close()}
                  >
                    {child.name}
                  </Link>
                </h3>
                {child.children?.length ? (
                  <DescendantLinks
                    categories={child.children}
                    onNavigate={() => close()}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <ShopZaloSupportLink className="category-menu__support">
        <Icon name="headphones" size={18} />
        <span>
          Cần chọn linh kiện?<strong>Hỏi hỗ trợ kỹ thuật</strong>
        </span>
        <Icon name="arrow-up-right" size={16} />
      </ShopZaloSupportLink>
    </nav>
  );
}

function DescendantLinks({
  categories,
  onNavigate,
}: {
  categories: CategoryNode[];
  onNavigate: () => void;
}) {
  return (
    <ul className="category-flyout__links">
      {categories.map((category) => (
        <li key={category.id}>
          <Link prefetch={false} href={category.href} onNavigate={onNavigate}>
            {category.name}
          </Link>
          {category.children?.length ? (
            <DescendantLinks
              categories={category.children}
              onNavigate={onNavigate}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
