import type { Metadata } from "next";
import { CheckoutPreview } from "@/components/checkout-preview";
export const metadata: Metadata = {
  title: "Kiểm tra lựa chọn mua ngay | Mạch Mở",
  robots: { index: false },
};
export default function CheckoutPage() {
  return <CheckoutPreview />;
}
