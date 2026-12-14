import type { Metadata } from "next";
import { TrackOrderPage } from "@/components/shopping/order-pages";
import { getCustomer } from "@/lib/auth/server";
export const metadata: Metadata = {
  title: "Theo dõi đơn hàng | VOLT Store",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const [{ orderId }, customer] = await Promise.all([params, getCustomer()]);
  return <TrackOrderPage id={orderId} backToOrders={Boolean(customer)} />;
}
