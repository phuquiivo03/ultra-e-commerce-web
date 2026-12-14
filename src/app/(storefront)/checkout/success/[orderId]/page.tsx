import type { Metadata } from "next";
import { OrderConfirmation } from "@/components/shopping/order-pages";
export const metadata: Metadata = {
  title: "Xác nhận đơn hàng | VOLT Store",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <OrderConfirmation id={orderId} />;
}
