"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/ui/icon";
import { SourcingNewIndicator } from "@/components/admin/sourcing/new-indicator";
import { SignOut } from "@/components/auth/sign-out";
import { adminQueryKeys } from "@/lib/admin/query-keys";
import { parseOrderFilters } from "@/lib/admin/orders/model";
import { parseSourcingFilters } from "@/lib/sourcing/model";

const navigation: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/admin/products", label: "Sản phẩm", icon: "box" },
  { href: "/admin/categories", label: "Danh mục", icon: "grid" },
  { href: "/admin/brands", label: "Thương hiệu", icon: "star" },
  { href: "/admin/spec-definitions", label: "Thông số kỹ thuật", icon: "sliders" },
];

const future = ["Tồn kho", "Khách hàng", "Khuyến mãi", "Cài đặt"];

export function AdminShell({ children, name, email, canReadOrders = false, sourcingCount = null, allowedNavigation }: { children: React.ReactNode; name: string; email: string; canReadOrders?: boolean; sourcingCount?: number | null; allowedNavigation?: string[] }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const prefetchTimer = useRef<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setCollapsed(window.localStorage.getItem("machmo-admin-sidebar") === "collapsed"), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const toggle = () => setCollapsed((value) => {
    const next = !value;
    window.localStorage.setItem("machmo-admin-sidebar", next ? "collapsed" : "expanded");
    return next;
  });
  const initials = name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toLocaleUpperCase("vi") || "A";
  const baseNavigation = allowedNavigation ? navigation.filter(item => allowedNavigation.includes(item.href)) : navigation;
  const items = canReadOrders ? [...baseNavigation, { href: "/admin/orders", label: "Đơn hàng", icon: "box" as const }] : baseNavigation;
  if (allowedNavigation?.includes("/admin/vouchers")) items.push({ href: "/admin/vouchers", label: "Voucher", icon: "credit-card" });
  if (allowedNavigation?.includes("/admin/sourcing")) items.push({ href: "/admin/sourcing", label: "Yêu cầu tìm linh kiện", icon: "cpu" });
  if (allowedNavigation?.includes("/admin/articles")) items.push({ href: "/admin/articles", label: "Bài viết", icon: "book-open" });
  if (allowedNavigation?.includes("/admin/articles")) items.push({ href: "/admin/projects", label: "Đề tài", icon: "book-open" });
  if (allowedNavigation?.includes("/admin/employees")) items.push({ href: "/admin/employees", label: "Nhân viên", icon: "headphones" });
  const current = items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const prefetchOnIntent = (href: string) => {
    if (prefetchTimer.current !== null) window.clearTimeout(prefetchTimer.current);
    prefetchTimer.current = window.setTimeout(() => {
      if (["/admin/categories", "/admin/brands", "/admin/spec-definitions"].includes(href)) {
        void queryClient.prefetchQuery({
          queryKey: adminQueryKeys.references.all,
          queryFn: async () => {
            const response = await fetch("/api/admin/references", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "list" }) });
            if (!response.ok) throw new Error("Unable to prefetch admin references");
            return response.json();
          },
          staleTime: 5 * 60 * 1000,
        });
      } else if (href === "/admin/orders" && canReadOrders) {
        const filters = parseOrderFilters({});
        void queryClient.prefetchQuery({
          queryKey: adminQueryKeys.orders.list(filters, ""),
          queryFn: async () => {
            const response = await fetch("/api/admin/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "list", filters, search: "" }) });
            if (!response.ok) throw new Error("Unable to prefetch admin orders");
            return response.json();
          },
          staleTime: 10 * 1000,
        });
      } else if (href === "/admin/sourcing" && allowedNavigation?.includes(href)) {
        const filters = parseSourcingFilters({});
        void queryClient.prefetchQuery({
          queryKey: adminQueryKeys.sourcing.list(filters, ""),
          queryFn: async () => {
            const response = await fetch("/api/admin/sourcing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "list", filters, search: "" }), cache: "no-store" });
            if (!response.ok) throw new Error("Unable to prefetch admin sourcing");
            return response.json();
          },
          staleTime: 10 * 1000,
        });
      }
    }, 150);
  };
  const cancelPrefetch = () => {
    if (prefetchTimer.current !== null) window.clearTimeout(prefetchTimer.current);
    prefetchTimer.current = null;
  };
  return <div className={`admin-shell ${collapsed ? "admin-shell--collapsed" : ""}`}>
    <aside className={`admin-sidebar ${drawer ? "admin-sidebar--open" : ""}`} aria-label="Điều hướng quản trị">
      <div className="admin-sidebar__brand"><span className="admin-mark">M</span><span className="admin-sidebar__brand-text"><strong>VOLT Store</strong><small>QUẢN TRỊ</small></span><button type="button" className="admin-sidebar__close" aria-label="Đóng menu" onClick={() => setDrawer(false)}><Icon name="close" size={18} /></button></div>
      <nav className="admin-nav">
        <p className="admin-nav__label">Danh mục</p>
        {items.map((item) => <Link key={item.href} href={item.href} className={`admin-nav__item ${pathname === item.href || pathname.startsWith(`${item.href}/`) ? "is-active" : ""}`} title={collapsed ? item.label : undefined} onPointerEnter={() => prefetchOnIntent(item.href)} onFocus={() => prefetchOnIntent(item.href)} onPointerLeave={cancelPrefetch} onBlur={cancelPrefetch} onClick={() => setDrawer(false)}><Icon name={item.icon} size={18} /><span>{item.label}</span>{item.href === "/admin/sourcing" ? <SourcingNewIndicator initial={sourcingCount} /> : null}</Link>)}
        <p className="admin-nav__label admin-nav__label--future">Sắp ra mắt</p>
        {future.map((item) => <span key={item} className="admin-nav__item admin-nav__item--disabled" aria-disabled="true"><Icon name="chevron-right" size={16} /><span>{item}</span></span>)}
      </nav>
      <div className="admin-sidebar__bottom"><Link href="/" className="admin-nav__item" title={collapsed ? "Về cửa hàng" : undefined} onClick={() => setDrawer(false)}><Icon name="arrow-up-right" size={18} /><span>Về cửa hàng</span></Link><button type="button" className="admin-collapse" onClick={toggle}><Icon name="chevron-right" size={16} className={collapsed ? "" : "admin-collapse__icon"} /><span>{collapsed ? "Mở rộng" : "Thu gọn menu"}</span></button></div>
    </aside>
    {drawer ? <button className="admin-sidebar-backdrop" type="button" aria-label="Đóng menu" onClick={() => setDrawer(false)} /> : null}
    <div className="admin-workspace">
      <header className="admin-header"><button type="button" className="admin-menu-trigger" aria-label="Mở menu" onClick={() => setDrawer(true)}><Icon name="menu" size={21} /></button><div className="admin-breadcrumb"><span>Quản trị</span><Icon name="chevron-right" size={14} /><strong>{current?.label ?? "Tổng quan"}</strong></div><div className="admin-header__account"><span className="admin-avatar" aria-hidden="true">{initials}</span><span className="admin-account__copy"><strong>{name}</strong><small>{email}</small></span><details className="admin-account-menu"><summary aria-label="Mở menu tài khoản"><Icon name="chevron-down" size={15} /></summary><div className="admin-account-menu__panel"><strong>{name}</strong><span>{email}</span><SignOut /></div></details></div></header>
      <main id="main-content" className="admin-main">{children}</main>
    </div>
  </div>;
}
