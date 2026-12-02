import Link from "next/link";

export default function Forbidden() {
  return <main id="main-content" className="auth-card">
    <h1>Không có quyền truy cập</h1>
    <p>Tài khoản của bạn chưa được cấp quyền sử dụng khu vực này.</p>
    <Link href="/" className="text-link">Về cửa hàng</Link>
  </main>;
}
