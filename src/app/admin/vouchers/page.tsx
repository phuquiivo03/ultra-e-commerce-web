import { forbidden } from "next/navigation";
import { hasPermission } from "@/lib/auth/authorization";
import { VoucherManager } from "@/components/admin/voucher-manager";

export default async function AdminVouchersPage() {
  if (!(await hasPermission("vouchers.manage"))) forbidden();
  return <VoucherManager />;
}
