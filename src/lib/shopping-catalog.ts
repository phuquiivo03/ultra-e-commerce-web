import { productDetailFixtures } from "@/data/product-detail/fixtures";
import { products } from "@/data/storefront";
import { purchaseProduct } from "@/lib/product-detail";
import type { Product } from "@/data/storefront";

// One canonical registry for cards, persisted cart references and stock validation.
export const shoppingProducts: Product[] = [
  ...products,
  ...productDetailFixtures.flatMap((product) =>
    product.variants?.length
      ? product.variants.map((variant) => purchaseProduct(product, variant))
      : [purchaseProduct(product)],
  ),
];
const byId = new Map(shoppingProducts.map((product) => [product.id, product]));
export function resolveShoppingProduct(id: string) {
  return byId.get(id);
}

export function canonicalCardProduct(product: Product): Product {
  const canonical = productDetailFixtures.find(
    (item) =>
      item.id === product.id ||
      item.slug === product.id ||
      (product.image && item.image === product.image && !product.variantLabel),
  );
  return canonical
    ? {
        ...canonical,
        requiresVariantSelection: Boolean(canonical.variants?.length),
      }
    : product;
}
