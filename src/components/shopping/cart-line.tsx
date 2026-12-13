"use client";
import Link from "next/link";
import { ProductIllustration } from "@/components/product-illustration";
import { CartQuantity } from "./cart-quantity";
import { useStorefront } from "@/components/storefront-interactions";
import { lineTotal, type CartItem } from "@/lib/pricing";
import { ProductPrice } from "@/components/product-price";
import { currency } from "@/lib/format";

export function CartLine({
  item,
  compact = false,
}: {
  item: CartItem;
  compact?: boolean;
}) {
  const { product, quantity } = item;
  const { removeItems, selectItems } = useStorefront();
  const unavailable =
    product.stock === 0 || product.availability === "out-of-stock";
  return (
    <article className={`cart-line${compact ? " cart-line--compact" : ""}`}>
      <input
        type="checkbox"
        aria-label={`Chọn ${product.name}`}
        checked={item.selected !== false && !unavailable}
        disabled={unavailable}
        onChange={(event) => selectItems([product.id], event.target.checked)}
      />
      <div className="cart-line__image">
        <ProductIllustration
          art={product.art}
          image={product.image}
          label={product.name}
          placeholder={!product.image}
        />
      </div>
      <div className="cart-line__identity">
        <Link
          className="shopping-product-link"
          href={product.detailHref ?? "/products"}
        >
          {product.name}
        </Link>
        <small>SKU: {product.sku ?? product.id}</small>
        {product.variantLabel ? (
          <small>Phiên bản: {product.variantLabel}</small>
        ) : null}
        <small
          className={unavailable ? "shopping-warning" : "shopping-available"}
        >
          {unavailable
            ? "Hết hàng · không thể thanh toán"
            : `Còn ${product.stock ?? "hàng"} ${product.stock === undefined ? "" : (product.sellingUnit ?? "cái")} (mẫu)`}
        </small>
      </div>
      <div className="cart-line__price">
        <span className="cart-line__mobile-label">Đơn giá </span>
        <ProductPrice product={product} quantity={quantity} />
        <small>/ {product.sellingUnit ?? "cái"}</small>
      </div>
      <div className="cart-line__quantity">
        <CartQuantity item={item} />
      </div>
      <strong className="cart-line__total">
        {currency.format(
          quantity > 0 && Number.isSafeInteger(quantity)
            ? lineTotal(product, quantity)
            : 0,
        )}
      </strong>
      <button
        type="button"
        className="shopping-text-button cart-line__remove"
        aria-label={`Xóa ${product.name}`}
        onClick={() => removeItems([product.id], true)}
      >
        Xóa
      </button>
    </article>
  );
}
