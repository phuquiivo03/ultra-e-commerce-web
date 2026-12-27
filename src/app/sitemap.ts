import type { MetadataRoute } from "next";

const BASE_URL = "https://www.voltstore.id.vn";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${BASE_URL}/products`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/sourcing`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
  ];
}
