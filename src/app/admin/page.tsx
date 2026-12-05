import { redirect } from "next/navigation";
import { hasPermission, requireAdminPage } from "@/lib/auth/authorization";

export default async function AdminPage() {
  await requireAdminPage();
  if (await hasPermission("products.read")) redirect("/admin/products");
  if (await hasPermission("orders.read")) redirect("/admin/orders");
  redirect("/admin/access-denied");
}
