import type { Metadata } from "next";
import Link from "next/link";
import { ProductInventory } from "@/components/admin/product-inventory";
import { ProductTable } from "@/components/admin/product-table";
import { hasPermission } from "@/lib/auth/authorization";

export const metadata: Metadata = { title: "Sản phẩm | Quản trị VOLT Store", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ tab, ...raw }, canExport, canManageInventory] = await Promise.all([
    searchParams, hasPermission("products.export"), hasPermission("inventory.manage"),
  ]);
  const query = new URLSearchParams(Object.entries(raw).flatMap(([key, entry]) => entry == null ? [] : Array.isArray(entry) ? entry.map((item) => [key, item] as [string, string]) : [[key, entry] as [string, string]]));
  query.delete("inventory");
  const productsHref = query.size ? `/admin/products?${query}` : "/admin/products";
  if (canManageInventory && tab === "inventory") return <ProductInventory productsHref={productsHref} />;
  const inventoryQuery = new URLSearchParams(query);
  inventoryQuery.set("tab", "inventory");
  return <>
    {canManageInventory && <nav className="admin-tabs admin-product-tabs" aria-label="Quản lý sản phẩm">
      <Link className="admin-tab is-active" href={productsHref} aria-current="page">Sản phẩm</Link>
      <Link className="admin-tab" href={`/admin/products?${inventoryQuery}`}>Tồn kho</Link>
    </nav>}
    <ProductTable query={query.toString()} canExport={canExport} />
  </>;
}
