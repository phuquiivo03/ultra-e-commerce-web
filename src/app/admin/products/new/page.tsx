import type { Metadata } from "next";
import { ProductEditor } from "@/components/admin/product-editor";
import { getAdminReferences } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Thêm sản phẩm | Quản trị VOLT Store", robots: { index: false, follow: false } };

export default async function NewProductPage() {
  return <ProductEditor initialProduct={null} references={await getAdminReferences()} />;
}
