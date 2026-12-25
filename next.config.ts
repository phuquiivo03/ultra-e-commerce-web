import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: { authInterrupts: true },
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
