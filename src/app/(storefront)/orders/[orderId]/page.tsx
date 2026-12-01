import type { Metadata } from "next";
import { TrackOrderPage } from "@/components/shopping/order-pages";
export const metadata: Metadata = {
  title: "Theo dõi đơn hàng | Mạch Mở",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <TrackOrderPage id={orderId} />;
}
