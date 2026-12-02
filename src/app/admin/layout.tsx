import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/auth/authorization";
import { AdminShell } from "@/components/admin/admin-shell";
import "./admin.css";

export const metadata: Metadata = {
  title: "Quản trị | MạchMở",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdminPage();
  const metadata = user.user_metadata as Record<string, unknown>;
  const name = typeof metadata.full_name === "string" ? metadata.full_name : typeof metadata.name === "string" ? metadata.name : user.email ?? "Quản trị viên";
  return <AdminShell name={name} email={user.email ?? ""}>{children}</AdminShell>;
}
