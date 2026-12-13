import type { Product } from "@/data/storefront";
import { currency } from "@/lib/format";
import { unitPrice } from "@/lib/pricing";

export function ProductPrice({ product, quantity, className = "", priceTestId }: {
  product: Pick<Product, "price" | "priceMax" | "originalPrice" | "originalPriceMax" | "pricingTiers">;
  quantity?: number;
  className?: string;
  priceTestId?: string;
}) {
  const price = unitPrice(product, quantity ?? 1);
  const originalPrice = quantity === undefined ? product.originalPrice : (product.pricingTiers ?? []).reduce(
    (original, tier) => quantity >= tier.minimum ? tier.originalPrice : original,
    product.originalPrice,
  );
  const range = (min: number, max?: number) => `${currency.format(min)}${max !== undefined && max > min ? ` – ${currency.format(max)}` : ""}`;
  return (
    <span className={`product-price ${className}`}>
      {originalPrice !== undefined && originalPrice > price ? (
        <del aria-label="Giá gốc">{range(originalPrice, quantity === undefined ? product.originalPriceMax : undefined)}</del>
      ) : null}
      <strong className="product-card__price" data-testid={priceTestId}>
        {range(price, quantity === undefined ? product.priceMax : undefined)}
      </strong>
    </span>
  );
}
