import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StorefrontInteractions } from "@/components/storefront-interactions";
import { ShoppingChrome } from "@/components/shopping/shopping-chrome";
import "./globals.css";
import "./shopping-enhancements.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-be-vietnam-pro",
});

export const metadata: Metadata = {
  title: "Mạch Mở — Linh kiện điện tử & Robotics",
  description:
    "Linh kiện chuẩn, kiến thức đủ sâu và cộng đồng maker sẵn sàng giúp bạn bắt đầu.",
  applicationName: "Mạch Mở",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body>
        <a className="skip-link" href="#main-content">
          Đến nội dung chính
        </a>
        <StorefrontInteractions>
          <ShoppingChrome header={<SiteHeader />} footer={<SiteFooter />}>
            {children}
          </ShoppingChrome>
        </StorefrontInteractions>
      </body>
    </html>
  );
}
