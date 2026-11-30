"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { CategoryNode } from "@/data/category-tree";
import { DesktopCategoryMenu } from "@/components/category-desktop-menu";
import { CategoryDrawer } from "@/components/category-drawer";
import { Icon } from "@/components/ui/icon";

const desktopQuery =
  "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
type Props = { categories: CategoryNode[]; variant?: "navbar" | "sidebar" };

// Route changes remount local menu state and dispose pending pointer timers.
export function CategoryNavigation(props: Props) {
  const pathname = usePathname();
  return (
    <CategoryNavigationContent key={pathname} {...props} pathname={pathname} />
  );
}

function CategoryNavigationContent({
  categories,
  variant = "navbar",
  pathname,
}: Props & { pathname: string }) {
  const [desktop, setDesktop] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const homepageSidebar = desktop && pathname === "/";

  useEffect(() => {
    const media = window.matchMedia(desktopQuery);
    const update = () => {
      setDesktop(media.matches);
      setExpanded(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target) &&
        desktop
      )
        setExpanded(false);
    }
    const closeOnHistory = () => setExpanded(false);
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("popstate", closeOnHistory);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("popstate", closeOnHistory);
    };
  }, [desktop, expanded]);

  if (variant === "sidebar") {
    return (
      <aside className="category-menu" id="homepage-categories">
        <DesktopCategoryMenu
          categories={categories}
          enabled={desktop}
          key={String(desktop)}
        />
      </aside>
    );
  }

  const close = (restoreFocus = false) => {
    setExpanded(false);
    if (restoreFocus) trigger.current?.focus();
  };

  return (
    <div className="category-dropdown" ref={root}>
      <button
        aria-controls={homepageSidebar ? "homepage-categories" : id}
        aria-expanded={homepageSidebar || expanded}
        aria-haspopup={!desktop ? "dialog" : undefined}
        className="all-categories"
        onClick={() => {
          if (homepageSidebar) {
            const sidebar = document.getElementById("homepage-categories");
            sidebar?.scrollIntoView({ block: "nearest" });
            sidebar
              ?.querySelector<HTMLAnchorElement>("[data-category-link]")
              ?.focus();
          } else setExpanded((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
          if (event.key === "ArrowDown" && desktop && !homepageSidebar) {
            event.preventDefault();
            setExpanded(true);
            requestAnimationFrame(() =>
              root.current
                ?.querySelector<HTMLAnchorElement>("[data-category-link]")
                ?.focus(),
            );
          }
        }}
        ref={trigger}
        type="button"
      >
        <Icon name="menu" size={18} />
        <span>Danh mục sản phẩm</span>
        <Icon
          className="all-categories__chevron"
          name="chevron-down"
          size={15}
        />
      </button>
      {desktop ? (
        expanded && !homepageSidebar ? (
          <DesktopCategoryMenu
            categories={categories}
            enabled
            id={id}
            onClose={close}
            overlay
          />
        ) : null
      ) : (
        <CategoryDrawer
          categories={categories}
          id={id}
          onClose={() => close()}
          open={expanded}
        />
      )}
    </div>
  );
}
