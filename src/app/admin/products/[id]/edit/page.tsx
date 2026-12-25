import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/admin/product-editor";
import { getAdminProduct, getAdminReferences } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Chỉnh sửa sản phẩm | Quản trị VOLT Store", robots: { index: false, follow: false } };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, references] = await Promise.all([getAdminProduct(id), getAdminReferences()]);
  if (!product) notFound();
  return <ProductEditor key={product.updated_at} initialProduct={product} references={references} />;
}
