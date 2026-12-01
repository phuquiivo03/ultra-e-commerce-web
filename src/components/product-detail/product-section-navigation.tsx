"use client";
import { useEffect, useRef, useState } from "react";
export function ProductSectionNavigation({
  sections,
}: {
  sections: { id: string; label: string }[];
}) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const nav = useRef<HTMLElement>(null);
  const ids = sections.map((section) => section.id).join(",");
  useEffect(() => {
    const elements = ids
      .split(",")
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-65px 0px -65% 0px", threshold: 0 },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [ids]);
  useEffect(() => {
    const selected = nav.current?.querySelector<HTMLElement>(
      `[href="#${active}"]`,
    );
    if (selected && nav.current)
      nav.current.scrollTo({
        left: selected.offsetLeft - nav.current.clientWidth / 3,
        behavior: "instant",
      });
  }, [active]);
  return (
    <nav className="pdp-section-nav" aria-label="Nội dung sản phẩm" ref={nav}>
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          aria-current={active === section.id ? "location" : undefined}
          onClick={() => setActive(section.id)}
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}
