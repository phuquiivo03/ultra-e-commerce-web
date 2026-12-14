import Link from "next/link";

export default function AccessDeniedPage() {
  return <section className="admin-empty-state admin-empty-state--large"><span className="admin-eyebrow">VOLT Store · QUẢN TRỊ</span><h1>Không có quyền truy cập</h1><p>Tài khoản của bạn chưa được cấp quyền quản trị. Hãy liên hệ người quản trị hệ thống để được hỗ trợ.</p><Link href="/" className="button button--primary">Về cửa hàng</Link></section>;
}
