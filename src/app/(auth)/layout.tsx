import { Brand } from "@/components/brand";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-shell">
    <header className="auth-header"><Brand /><Link href="/" className="text-link">← Về cửa hàng</Link></header>
    <main id="main-content" className="auth-main">{children}</main>
    <footer className="auth-footer">VOLT Store · Đồng hành cùng dự án của bạn</footer>
  </div>;
}
