import type { Metadata } from "next";
import "@/components/sourcing/sourcing.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Tìm linh kiện theo yêu cầu | VOLT Store",
  description:
    "Gửi nhu cầu linh kiện, VOLT Store hỗ trợ tìm nguồn hàng và tư vấn qua Zalo. Miễn phí gửi yêu cầu, không bắt buộc mua hàng.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function SourcingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
