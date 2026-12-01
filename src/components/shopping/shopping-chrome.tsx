"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";

export function ShoppingChrome({
  header,
  footer,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const {fixture}=useStorefront();
  const path = usePathname();
  const focused = path.startsWith("/checkout");
  return (
    <>
      {focused ? (
        <>
          <header className="checkout-header">
            <div className="container">
              <Link className="brand" href="/">
                <span className="brand__mark">
                  <Icon name="cpu" size={25} />
                </span>
                <span className="brand__copy">
                  <strong>
                    Mạch<span>Ultra</span>
                  </strong>
                  <small>LINH KIỆN & ROBOTICS</small>
                </span>
              </Link>
              <Link href="/cart" className="checkout-back">
                ← Trở lại giỏ hàng
              </Link>
              <a className="checkout-support" href="tel:02866704455">
                <Icon name="headphones" size={18} /> Hỗ trợ: 0868686868
              </a>
            </div>
          </header>
          <nav
            className="checkout-progress container"
            aria-label="Tiến trình mua hàng"
          >
            <Link href="/cart">✓ Giỏ hàng</Link>
            <span aria-hidden="true">—</span>
            <span aria-current={path === "/checkout" ? "step" : undefined}>
              ② Thanh toán
            </span>
            <span aria-hidden="true">—</span>
            <span
              aria-current={path.includes("/success/") ? "step" : undefined}
            >
              ③ Hoàn tất
            </span>
          </nav>
        </>
      ) : (
        header
      )}
      {children}
      {focused ? (
        <footer className="checkout-footer container" id="footer">
          <Icon name="shield-check" size={16} />
          <span>
            {fixture?"Trải nghiệm mua sắm mô phỏng · Không thu tiền hoặc giao hàng thật.":"Đặt hàng an toàn · Giá và tồn kho được kiểm tra trên máy chủ."}
          </span>
          <Link href="/track-order">Tra cứu đơn hàng</Link>
        </footer>
      ) : (
        footer
      )}
    </>
  );
}
