import type { Metadata } from "next";
import { PaymentPage } from "@/components/shopping/order-pages";
export const metadata: Metadata = {
  title: "Thanh toán mô phỏng | Mạch Mở",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <PaymentPage id={orderId} />;
}
