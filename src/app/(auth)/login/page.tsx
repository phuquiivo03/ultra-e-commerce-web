import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { getCustomer } from "@/lib/auth/server";
import { customerDestination, loginPath, safeReturnPath } from "@/lib/auth/navigation";
import { trustedSiteOrigin } from "@/lib/auth/origin";

export const metadata: Metadata = { title: "Đăng nhập | VOLT Store", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnPath(params.next);
  const customer = await getCustomer();
  if (customer) redirect(customerDestination(customer.complete, next));
  const origin = trustedSiteOrigin();
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);
  const message = params.error === "cancelled" ? "Bạn đã hủy đăng nhập Google. Bạn có thể thử lại khi sẵn sàng."
    : params.error ? "Đăng nhập chưa hoàn tất hoặc phiên đã hết hạn. Vui lòng thử lại." : "";
  return <section className="auth-card">
    <span className="auth-eyebrow">TÀI KHOẢN VOLT Store</span>
    <h1>Chào mừng bạn đến với VOLT Store</h1>
    <p>Đăng nhập để lưu thông tin giao hàng, quản lý tài khoản và mua sắm thuận tiện hơn.</p>
    {message ? <p className="auth-notice" role="alert">{message}</p> : null}
    <GoogleSignIn callbackUrl={callback.href} loginUrl={new URL(loginPath(next), origin).href} />
    <p className="auth-legal">
      Khi tiếp tục, bạn đồng ý với <Link href="/terms">Điều khoản sử dụng</Link>. Xem{" "}
      <Link href="/privacy">Chính sách bảo mật</Link> để biết cách VOLT Store xử lý dữ liệu.
    </p>
    <Link href="/" className="text-link auth-back">← Tiếp tục khám phá cửa hàng</Link>
  </section>;
}
