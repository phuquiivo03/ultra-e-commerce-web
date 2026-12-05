import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  orderFilterQuery,
  parseOrderFilters,
  uuidPattern,
} from "@/lib/admin/orders/model";
import {
  getOrderDetail,
  orderCapabilities,
  orderPageContext,
} from "@/lib/admin/orders/queries";
import { OrderDetailView } from "@/components/admin/orders/order-detail";
import "../orders.css";
export const metadata: Metadata = {
  title: "Chi tiết đơn hàng | Quản trị MạchMở",
  robots: { index: false, follow: false },
};
export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await orderPageContext();
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const [order, capabilities] = await Promise.all([
    getOrderDetail(context, id),
    orderCapabilities(context),
  ]);
  if (!order) notFound();
  return (
    <OrderDetailView
      order={order}
      capabilities={capabilities}
      backQuery={orderFilterQuery(parseOrderFilters(await searchParams))}
    />
  );
}
