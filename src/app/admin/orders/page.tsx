import type { Metadata } from "next";
import { OrderList } from "@/components/admin/orders/order-list";
import { parseOrderFilters } from "@/lib/admin/orders/model";
import {
  getOrderList,
  orderCapabilities,
  orderPageContext,
} from "@/lib/admin/orders/queries";
import "./orders.css";
export const metadata: Metadata = {
  title: "Quản lý đơn hàng | MạchMở",
  robots: { index: false, follow: false },
};
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await orderPageContext();
  const filters = parseOrderFilters(await searchParams);
  const [initial, capabilities] = await Promise.all([
    getOrderList(context, filters),
    orderCapabilities(context),
  ]);
  return (
    <OrderList
      initial={initial}
      filters={filters}
      capabilities={capabilities}
    />
  );
}
