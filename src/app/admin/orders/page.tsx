import type { Metadata } from "next";
import { OrderList } from "@/components/admin/orders/order-list";
import { parseOrderFilters } from "@/lib/admin/orders/model";
import { paymentReviewAfterHours } from "@/lib/server/payment-config";
import "./orders.css";
export const metadata: Metadata = {
  title: "Quản lý đơn hàng | VOLT Store",
  robots: { index: false, follow: false },
};
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseOrderFilters(await searchParams);
  return (
    <OrderList
      reviewAfterHours={paymentReviewAfterHours()}
      filters={filters}
    />
  );
}
