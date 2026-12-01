import type { Product, PurchaseRules } from "@/data/storefront";

export function unitPrice(
  product: Pick<Product, "price" | "pricingTiers">,
  quantity = 1,
) {
  return (product.pricingTiers ?? []).reduce(
    (price, tier) => (quantity >= tier.minimum ? tier.price : price),
    product.price,
  );
}
export function lineTotal(
  product: Pick<Product, "price" | "pricingTiers">,
  quantity: number,
) {
  return unitPrice(product, quantity) * quantity;
}
export function quantityError(
  product: PurchaseRules & {
    stock?: number;
    availability?: Product["availability"];
  },
  quantity: number,
  alreadyInCart = 0,
) {
  const minimum = product.minimumQuantity ?? 1;
  const step = product.quantityStep ?? 1;
  if (product.availability === "out-of-stock" || product.stock === 0)
    return "Sản phẩm hiện hết hàng.";
  if (!Number.isSafeInteger(quantity) || quantity < minimum)
    return `Nhập số lượng nguyên, tối thiểu ${minimum} ${product.sellingUnit ?? "cái"}.`;
  if ((quantity - minimum) % step !== 0)
    return `Mua tối thiểu ${minimum}, tăng theo bội số ${step}.`;
  if (
    !Number.isSafeInteger(quantity + alreadyInCart) ||
    quantity + alreadyInCart > (product.stock ?? Number.MAX_SAFE_INTEGER)
  )
    return `Có thể thêm tối đa ${Math.max(0, (product.stock ?? 0) - alreadyInCart)} ${product.sellingUnit ?? "cái"}; đã có ${alreadyInCart} trong giỏ.`;
  return "";
}
export type CartItem = { product: Product; quantity: number; selected?: boolean };
// Validate the entire bundle before committing any line. Used by every shopping entry point.
export function addCartItems(cart: CartItem[], additions: CartItem[]) {
  let next = [...cart];
  for (const item of additions) {
    const existing = next.find((line) => line.product.id === item.product.id);
    const error = quantityError(
      item.product,
      item.quantity,
      existing?.quantity ?? 0,
    );
    if (error) return { ok: false as const, error, cart };
    next = existing
      ? next.map((line) =>
          line.product.id === item.product.id
            ? { ...line, product: item.product, quantity: line.quantity + item.quantity }
            : line,
        )
      : [...next, item];
  }
  return { ok: true as const, error: "", cart: next };
}
