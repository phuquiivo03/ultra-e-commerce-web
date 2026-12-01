import type { Metadata } from "next";
import { CartPageClient } from "@/components/shopping/cart-page";
export const metadata: Metadata = {
  title: "Giỏ hàng | Mạch Mở",
  robots: { index: false },
};
export default function CartPage() {
  return <CartPageClient />;
}
