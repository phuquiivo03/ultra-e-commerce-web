"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";

const links = [
  { label: "Trang chủ", href: "/" },
  { label: "Sản phẩm", href: "/products" },
  { label: "Tìm linh kiện", href: "/sourcing?source=navigation" },
  { label: "Đề tài theo đồ án", href: "/#goc-maker" },
  { label: "Thương hiệu", href: "/#thuong-hieu" },
];

export function PrimaryNavigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Điều hướng chính" className="main-navigation__links">
      {links.map((link) => (
        <Link
          href={link.href}
          key={link.label}
          aria-current={
            (link.href === "/" && pathname === "/") ||
            (link.href === "/products" && pathname.startsWith("/products")) ||
            (link.href.startsWith("/sourcing") && pathname.startsWith("/sourcing"))
              ? "page"
              : undefined
          }
        >
          {link.label}
        </Link>
      ))}
      <Link className="main-navigation__sale" href="/#san-pham-moi">
        <Icon name="sparkles" size={15} />
        Ưu đãi
      </Link>
    </nav>
  );
}
