"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { projectCategoryGroups } from "@/data/projects";
import { blogSearch } from "@/lib/blog/model";
import styles from "./primary-navigation.module.css";

const links = [
  { label: "Trang chủ", href: "/" },
  { label: "Sản phẩm", href: "/products" },
  { label: "Tìm linh kiện", href: "/sourcing?source=navigation" },
  // { label: "Đề tài theo đồ án", href: "/projects" },
  { label: "Bài viết", href: "/blog" },
];

function isCurrentPage(pathname: string, href: string) {
  const [linkPath] = href.split("?");
  return (
    pathname === linkPath ||
    (linkPath !== "/" && pathname.startsWith(`${linkPath}/`))
  );
}

export function PrimaryNavigation() {
  const pathname = usePathname();
  return <PrimaryNavigationContent key={pathname} pathname={pathname} />;
}

function PrimaryNavigationContent({ pathname }: { pathname: string }) {
  const [projectsOpen, setProjectsOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!projectsOpen) return;

    function closeOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        setProjectsOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement))
        trigger.current?.focus();
      setProjectsOpen(false);
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [projectsOpen]);

  return (
    <nav
      aria-label="Điều hướng chính"
      className={styles.navigation}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setProjectsOpen(false);
      }}
      onPointerLeave={(event) => {
        if (
          event.pointerType === "mouse" &&
          !panel.current?.contains(document.activeElement)
        ) {
          setProjectsOpen(false);
        }
      }}
      ref={root}
    >
      <div className="main-navigation__bar">
        <div className="main-navigation__links">
          {links.map((link) =>
            link.href === "/projects" ? (
              <button
                aria-controls={panelId}
                aria-expanded={projectsOpen}
                className={styles.trigger}
                data-active={isCurrentPage(pathname, link.href)}
                key={link.label}
                onClick={() => setProjectsOpen((open) => !open)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowDown") return;
                  event.preventDefault();
                  setProjectsOpen(true);
                  requestAnimationFrame(() =>
                    panel.current?.querySelector("a")?.focus(),
                  );
                }}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setProjectsOpen(true);
                }}
                ref={trigger}
                type="button"
              >
                {link.label}
                <Icon name="chevron-down" size={14} />
              </button>
            ) : (
              <Link
                href={link.href}
                key={link.label}
                onPointerEnter={() => setProjectsOpen(false)}
                aria-current={
                  isCurrentPage(pathname, link.href) ? "page" : undefined
                }
              >
                {link.label}
              </Link>
            ),
          )}
          {/* <Link className="main-navigation__sale" href="/#san-pham-moi">
            <Icon name="sparkles" size={15} />
            Ưu đãi
          </Link> */}
        </div>
        <Link
          aria-current={
            isCurrentPage(pathname, "/goc-kien-thuc") ? "page" : undefined
          }
          className="main-navigation__help"
          href="/goc-kien-thuc"
          onPointerEnter={() => setProjectsOpen(false)}
        >
          <Icon name="book-open" size={16} /> Góc kiến thức
        </Link>
      </div>
      <div
        className={styles.panel}
        hidden={!projectsOpen}
        id={panelId}
        ref={panel}
      >
        <div className={styles.columns}>
          {projectCategoryGroups.map((discipline) => (
            <div
              aria-labelledby={`${panelId}-${discipline.id}`}
              key={discipline.id}
              role="group"
            >
              <h2 className={styles.heading} id={`${panelId}-${discipline.id}`}>
                <Icon name={discipline.icon} size={20} />
                <Link
                  href={`/projects${blogSearch({ type: discipline.id, page: 1 })}`}
                  onClick={() => setProjectsOpen(false)}
                >
                  {discipline.label}
                </Link>
              </h2>
              <ul className={styles.list}>
                {discipline.types.map((type) => (
                  <li key={type.id}>
                    <Link
                      className={styles.link}
                      href={`/projects${blogSearch({ type: type.id, page: 1 })}`}
                      onClick={() => setProjectsOpen(false)}
                    >
                      {type.label}
                      <Icon name="chevron-right" size={14} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </nav>
  );
}
