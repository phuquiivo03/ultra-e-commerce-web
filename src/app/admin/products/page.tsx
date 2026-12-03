import type { Metadata } from "next";
import { getAdminProducts, getAdminReferences } from "@/lib/admin/queries";
import { ProductTable } from "@/components/admin/product-table";

export const metadata: Metadata = { title: "Sản phẩm | Quản trị MạchMở", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const value = (key: string) => Array.isArray(raw[key]) ? raw[key]?.[0] : raw[key];
  const query = new URLSearchParams(Object.entries(raw).flatMap(([key, entry]) => entry == null ? [] : Array.isArray(entry) ? entry.map((item) => [key, item] as [string, string]) : [[key, entry] as [string, string]])).toString();
  const [result, references] = await Promise.all([getAdminProducts({ q: value("q"), status: value("status"), category: value("category"), brand: value("brand"), inventory: value("inventory"), quality: value("quality"), sort: value("sort"), page: value("page"), pageSize: value("pageSize") }), getAdminReferences()]);
  return <ProductTable {...result} query={query} categories={references.categories} brands={references.brands} />;
}
