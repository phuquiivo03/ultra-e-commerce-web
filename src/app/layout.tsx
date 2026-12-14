import { fixtureMode } from "@/lib/supabase/env";
import type { Metadata } from "next";
import { StorefrontInteractions } from "@/components/storefront-interactions";
import { TopLoadingBar } from "@/components/top-loading-bar";
import "./globals.css";
import "./shopping-enhancements.css";
import "./auth.css";

export const metadata: Metadata = {
  title: "VOLT Store — Linh kiện điện tử & Robotics",
  description:
    "Linh kiện chuẩn, kiến thức đủ sâu và cộng đồng maker sẵn sàng giúp bạn bắt đầu.",
  applicationName: "VOLT Store",
  openGraph: {
    title: "VOLT STORE — Linh kiện điện tử & Robotics",
    images: [
      {
        url: "/banners/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "VOLT STORE",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <TopLoadingBar />
        <a className="skip-link" href="#main-content">
          Đến nội dung chính
        </a>
        <StorefrontInteractions fixture={fixtureMode()}>
          {children}
        </StorefrontInteractions>
      </body>
    </html>
  );
}
