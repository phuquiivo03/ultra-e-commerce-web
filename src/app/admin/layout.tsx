import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/authorization";

export const metadata: Metadata = {
  title: "Quản trị | MạchMở",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return <main id="main-content" className="container section">
    <Link href="/" className="text-link">← Về cửa hàng MạchMở</Link>
    {children}
  </main>;
}
