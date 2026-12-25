import { fixtureMode } from "@/lib/supabase/env";
import type { Metadata } from "next";
import { shopZaloUrl } from "@/lib/server/support-contact";
import { StorefrontInteractions } from "@/components/storefront-interactions";
import { TopLoadingBar } from "@/components/top-loading-bar";
import "react-toastify/dist/ReactToastify.css";
import "./globals.css";
import "./shopping-enhancements.css";
import "./auth.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.voltstore.id.vn"),

  title: "VOLT Store — Linh kiện điện tử & Robotics",
  description:
    "Linh kiện chuẩn, kiến thức đủ sâu và cộng đồng maker sẵn sàng giúp bạn bắt đầu.",

  applicationName: "VOLT Store",

  openGraph: {
    title: "VOLT STORE — Linh kiện điện tử & Robotics",
    description:
      "Linh kiện chuẩn, kiến thức đủ sâu và cộng đồng maker sẵn sàng giúp bạn bắt đầu.",
    url: "https://www.voltstore.id.vn",
    siteName: "VOLT STORE",
    locale: "vi_VN",
    type: "website",
    images: [
      {
        url: "/banners/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "VOLT STORE",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "VOLT STORE — Linh kiện điện tử & Robotics",
    images: ["/banners/opengraph-image.png"],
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
        <StorefrontInteractions fixture={fixtureMode()} zaloUrl={shopZaloUrl()}>
          {children}
        </StorefrontInteractions>
      </body>
    </html>
  );
}
