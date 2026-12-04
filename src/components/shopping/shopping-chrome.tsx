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
  const focused = path === "/checkout" || path.startsWith("/checkout/");
  const checkoutFinished = path.startsWith("/checkout/success/");
  const currentStep = checkoutFinished ? 2 : 1;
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
            <ol className="checkout-progress__steps">
              {[
                { label: "Giỏ hàng", icon: "shopping-bag" as const },
                { label: "Thanh toán", icon: "credit-card" as const },
                { label: "Hoàn tất", icon: "check" as const },
              ].map((step, index) => {
                const complete = index < currentStep;
                const current = index === currentStep;
                return (
                  <li
                    className={`checkout-progress__step${complete ? " is-complete" : ""}${current ? " is-current" : ""}`}
                    aria-current={current ? "step" : undefined}
                    key={step.label}
                  >
                    <span className="checkout-progress__marker">
                      <Icon
                        name={complete ? "check" : step.icon}
                        size={15}
                      />
                    </span>
                    <span>{step.label}</span>
                  </li>
                );
              })}
            </ol>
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
