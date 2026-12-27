import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { authInterrupts: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Chống nhúng web vào iframe trang khác (clickjacking ở
          // /login, /checkout, /admin). Nếu sau này cần tự nhúng
          // chính mình thì đổi DENY thành SAMEORIGIN.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // CSP chạy chế độ Report-Only trước: trình duyệt chỉ báo
          // vi phạm trong console, không chặn gì, nên không sợ vỡ web.
          // Chạy vài ngày, console sạch thì đổi tên header thành
          // "Content-Security-Policy" để bắt đầu chặn thật.
          {
            key: "Content-Security-Policy-Report-Only",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "frame-ancestors 'none'",
              "form-action 'self'",
              "object-src 'none'",
              "img-src 'self' data: blob: https://*.supabase.co",
              "font-src 'self' data: https://fonts.gstatic.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
            ].join("; "),
          },
        ],
      },
    ];
  },
  async rewrites() {
    const has = [{ type: "header" as const, key: "x-storefront-filter", value: "1" }];
    return {
      beforeFiles: [
        { source: "/", destination: "/storefront-filter", has },
        { source: "/products", destination: "/storefront-filter/products", has },
        { source: "/products/:category", destination: "/storefront-filter/products/:category", has },
      ],
    };
  },
  images: {
    remotePatterns: [
      new URL("https://sumcrmxjwtsukqdsiaoy.supabase.co/storage/v1/object/public/**"),
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL
        ? [
            new URL(
              "/storage/v1/object/public/product-images/**",
              process.env.NEXT_PUBLIC_SUPABASE_URL,
            ),
          ]
        : []),
    ],
    dangerouslyAllowLocalIP: process.env.MACHMO_ENV === "local",
    maximumRedirects: 0,
  },
  distDir: process.env.MACHMO_DIST_DIR ?? ".next",
  outputFileTracingIncludes: {
    "/api/account/profile": ["./public/data/locations/wards/*.json"],
    "/checkout": ["./public/data/locations/wards/*.json"],
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
