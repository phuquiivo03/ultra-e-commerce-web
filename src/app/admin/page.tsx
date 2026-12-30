import { redirect } from "next/navigation";
import { hasPermission, requireAdminPage } from "@/lib/auth/authorization";

export default async function AdminPage() {
  await requireAdminPage();
  if (await hasPermission("products.read")) redirect("/admin/products");
  if (await hasPermission("orders.read")) redirect("/admin/orders");
  if (await hasPermission("vouchers.manage")) redirect("/admin/vouchers");
  if (await hasPermission("articles.manage")) redirect("/admin/articles");
  if (await hasPermission("employees.manage")) redirect("/admin/employees");
  redirect("/admin/access-denied");
}
