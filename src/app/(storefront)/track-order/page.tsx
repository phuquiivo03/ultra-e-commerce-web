import type { Metadata } from "next";
import { TrackOrderPage } from "@/components/shopping/order-pages";
export const metadata: Metadata = {
  title: "Tra cứu đơn hàng | Mạch Mở",
  robots: { index: false },
};
export default function Page() {
  return <TrackOrderPage />;
}
