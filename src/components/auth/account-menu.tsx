"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { createContext, Suspense, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SignOut } from "./sign-out";
import { CustomerAvatar, type CustomerDisplay } from "./customer-identity";
import { loginPath, safeReturnPath } from "@/lib/auth/navigation";
import { useStorefront } from "@/components/storefront-interactions";

import { createBrowserSupabase } from "@/lib/supabase/client";

type LoginLinkProps = { className?: string; children: React.ReactNode };
type HeaderCustomer = Pick<CustomerDisplay, "name" | "avatar">;
const HeaderCustomerContext = createContext<HeaderCustomer | null>(null);

export function HeaderAccount({ children, fixture }: { children: React.ReactNode; fixture: boolean }) {
  const [customer, setCustomer] = useState<HeaderCustomer | null>(null);
  useEffect(() => {
    if (fixture) return;
    let pending: AbortController | undefined;
    let identity: string | undefined;
    function refresh() {
      pending?.abort();
      if (!identity) return;
      const controller = new AbortController();
      pending = controller;
      fetch("/api/account/profile", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) return;
          const data: { customer: HeaderCustomer | null } = await response.json();
          if (!controller.signal.aborted) setCustomer(data.customer);
        })
        .catch(() => {});
    }
    const { data: { subscription } } = createBrowserSupabase().auth.onAuthStateChange((_event, session) => {
      if (identity === session?.user.id) return;
      identity = session?.user.id;
      setCustomer(null);
      refresh();
    });
    window.addEventListener("profile:updated", refresh);
    return () => {
      pending?.abort();
      subscription.unsubscribe();
      window.removeEventListener("profile:updated", refresh);
    };
  }, [fixture]);

  return <HeaderCustomerContext.Provider value={customer}>{children}</HeaderCustomerContext.Provider>;
}

export function HeaderAccountLinks() {
  const customer = useContext(HeaderCustomerContext);
  return <>
    <Link href={customer ? "/account/orders" : "/track-order"}>{customer ? "Đơn hàng của tôi" : "Theo dõi đơn hàng"}</Link>
    {customer ? <Link href="/account/profile">Tài khoản của tôi</Link> : <LoginLink>Đăng nhập</LoginLink>}
  </>;
}

export function LoginLink(props: LoginLinkProps) {
  return <Suspense fallback={<LoginAnchor {...props} search="" />}>
    <LoginLinkWithQuery {...props} />
  </Suspense>;
}

function LoginLinkWithQuery(props: LoginLinkProps) {
  return <LoginAnchor {...props} search={useSearchParams().toString()} />;
}

function LoginAnchor({ className, children, search }: LoginLinkProps & { search: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const current = `${pathname}${search ? `?${search}` : ""}`;
  return <Link className={className} href={loginPath(current)} onClick={(event) => {
    // Read search/hash only at interaction time so server markup matches hydration.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(loginPath(safeReturnPath(window.location.pathname + window.location.search + window.location.hash)));
  }}>{children}</Link>;
}

export function AccountMenu() {
  const customer = useContext(HeaderCustomerContext);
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
      <Icon name="chevron-down" size={14} className="account-menu__chevron" />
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
