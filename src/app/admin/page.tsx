import { requireAdminPage } from "@/lib/auth/authorization";

export default async function AdminPage() {
  // Layouts do not rerun on every client navigation. Protect each data entry point.
  await requireAdminPage();
  return <section className="auth-card">
    <span className="auth-eyebrow">MẠCHMỞ</span>
    <h1>Quản trị cửa hàng</h1>
    <p>Bạn đã được cấp quyền truy cập khu vực quản trị.</p>
  </section>;
}
