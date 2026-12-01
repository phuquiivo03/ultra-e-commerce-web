import type { Metadata } from "next";
import { CheckoutPageClient } from "@/components/shopping/checkout-page";
export const metadata: Metadata = {
  title: "Thanh toán | Mạch Mở",
  robots: { index: false },
};
export default function CheckoutPage() {
  return <CheckoutPageClient />;
}
