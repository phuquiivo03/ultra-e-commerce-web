import type { Metadata } from "next";
import { ProductTable } from "@/components/admin/product-table";

export const metadata: Metadata = { title: "Sản phẩm | Quản trị VOLT Store", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const query = new URLSearchParams(Object.entries(raw).flatMap(([key, entry]) => entry == null ? [] : Array.isArray(entry) ? entry.map((item) => [key, item] as [string, string]) : [[key, entry] as [string, string]])).toString();
  return <ProductTable query={query} />;
}
