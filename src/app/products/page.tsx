import type { Metadata } from "next";
import { CatalogPage } from "@/components/catalog/catalog-page";
import { getCatalogCategory } from "@/data/catalog/mock-categories";

export const metadata: Metadata = {
  title: "Linh kiện điện tử | Mạch Mở",
  description:
    "Khám phá mạch phát triển, cảm biến và module nguồn. Trang danh mục dùng dữ liệu mẫu.",
};
export default function ProductsPage() {
  return <CatalogPage category={getCatalogCategory()!} />;
}
