import type { Product } from "@/data/storefront";
// Public UI references only; checkout never trusts this registry for price or inventory.
const products = new Map<string, Product>();
export function registerShoppingProducts(values: Product[]) {
  for (const p of values) products.set(p.variantId ?? p.id, { ...p, id: p.variantId ?? p.id });
}
export function resolveShoppingProduct(id: string) { return products.get(id); }
export function canonicalCardProduct(product: Product): Product { return product; }
