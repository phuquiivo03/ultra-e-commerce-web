import type { Metadata } from "next";
import { CatalogPage } from "@/components/catalog/catalog-page";
export const metadata: Metadata = {
  title: "Linh kiện điện tử | VOLT Store",
  description: "Khám phá mạch phát triển, cảm biến và module nguồn.",
};
export const revalidate = 300;

export default function ProductsPage() {
  return <CatalogPage />;
}
