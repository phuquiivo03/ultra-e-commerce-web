"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SignOut } from "./sign-out";
import { CustomerAvatar, type CustomerDisplay } from "./customer-identity";
import { loginPath, safeReturnPath } from "@/lib/auth/navigation";
import { useStorefront } from "@/components/storefront-interactions";

export function LoginLink({ className, children }: { className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const current = `${pathname}${search ? `?${search}` : ""}`;
  return <Link className={className} href={loginPath(current)} onClick={(event) => {
    // Read search/hash only at interaction time so server markup matches hydration.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(loginPath(safeReturnPath(window.location.pathname + window.location.search + window.location.hash)));
  }}>{children}</Link>;
}

export function AccountMenu({ customer }: { customer: CustomerDisplay | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { openPanel } = useStorefront();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  if (!customer) return <LoginLink className="header-action header-action--account"><span className="header-action__icon"><Icon name="user" size={21} /></span><small>Đăng nhập</small></LoginLink>;
  return <div className="account-menu" ref={ref} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
  }} onKeyDown={event => { if (event.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } }}>
    <button ref={trigger} type="button" className="header-action header-action--account" aria-expanded={open} aria-controls="customer-menu" aria-label={`Tài khoản của ${customer.name}`} onClick={() => setOpen(!open)}>
      <CustomerAvatar {...customer} />
      {/* <small className="account-name">{customer.name}</small> */}
    </button>
    {open ? <div id="customer-menu" className="account-menu__panel">
      <Link href="/account/profile" onClick={() => setOpen(false)}>Thông tin tài khoản</Link>
      <Link href="/account/orders" onClick={() => setOpen(false)}>Đơn hàng của tôi</Link>
      <Link href="/account/sourcing" onClick={() => setOpen(false)}>Yêu cầu tìm linh kiện</Link>
      <button type="button" onClick={() => { setOpen(false); openPanel("favorites"); }}>Sản phẩm yêu thích</button>
      <button type="button" onClick={() => { setOpen(false); openPanel({ type: "vouchers", returnFocusTo: trigger.current }); }}>Voucher</button>
      <SignOut />
    </div> : null}
  </div>;
}
