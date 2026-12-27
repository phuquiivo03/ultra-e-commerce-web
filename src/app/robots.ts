import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/login",
        "/cart",
        "/checkout",
        "/track-order",
        "/api/",
      ],
    },
    sitemap: "https://www.voltstore.id.vn/sitemap.xml",
  };
}
