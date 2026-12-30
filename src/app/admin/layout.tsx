import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/auth/authorization";
import type { Permission } from "@/lib/auth/permissions";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminQueryProvider } from "@/components/admin/admin-query-provider";
import "./admin.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị | VOLT Store",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, client } = await requireAdminPage();
  const sections: Array<[string, Permission]> = [
    ["/admin/products", "products.read"],
    ["/admin/categories", "categories.manage"],
    ["/admin/brands", "brands.manage"],
    ["/admin/spec-definitions", "specifications.manage"],
    ["/admin/orders", "orders.read"],
    ["/admin/vouchers", "vouchers.manage"],
    ["/admin/articles", "articles.manage"],
    ["/admin/employees", "employees.manage"],
    ["/admin/sourcing", "sourcing.read"],
  ];
  const allowedNavigation = (
    await Promise.all(
      sections.map(async ([href, permission]) => {
        const { data, error } = await client.rpc("has_permission", {
          p_permission: permission,
        });
        if (error)
          throw new Error("Không thể kiểm tra quyền truy cập quản trị.");
        return data ? href : null;
      }),
    )
  ).filter((href): href is string => href !== null);
  let sourcingCount: number | null = null;
  if (allowedNavigation.includes("/admin/sourcing")) {
    const count = await client.rpc("sourcing_new_count");
    if (!count.error) sourcingCount = count.data;
  }
  const metadata = user.user_metadata as Record<string, unknown>;
  const name =
    typeof metadata.full_name === "string"
      ? metadata.full_name
      : typeof metadata.name === "string"
        ? metadata.name
        : (user.email ?? "Quản trị viên");
  return (
    <AdminQueryProvider userId={user.id}>
      <AdminShell
      allowedNavigation={allowedNavigation}
      canReadOrders={allowedNavigation.includes("/admin/orders")}
      sourcingCount={sourcingCount}
      name={name}
      email={user.email ?? ""}
      >
        {children}
      </AdminShell>
    </AdminQueryProvider>
  );
}
