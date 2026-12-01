"use client";
import Link from "next/link";
import { useState } from "react";
import { ProductIllustration } from "@/components/product-illustration";
import { QuantitySelector } from "@/components/quantity-selector";
import { useStorefront } from "@/components/storefront-interactions";
import {
  quantityError,
  unitPrice,
  lineTotal,
  type CartItem,
} from "@/lib/pricing";
import { currency } from "@/lib/format";

export function CartLine({
  item,
  compact = false,
}: {
  item: CartItem;
  compact?: boolean;
}) {
  const { product, quantity } = item;
  const { updateQuantity, removeItems, selectItems } = useStorefront();
  const [draft, setDraft] = useState(String(quantity));
  const [previous, setPrevious] = useState(quantity);
  if (!Object.is(previous, quantity)) {
    setPrevious(quantity);
    setDraft(String(quantity));
  }
  const error = quantityError(product, quantity);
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
        {currency.format(unitPrice(product, quantity))}
        <small>/ {product.sellingUnit ?? "cái"}</small>
      </div>
      <div className="cart-line__quantity">
        <QuantitySelector
          value={draft}
          label={`Số lượng ${product.name}`}
          minimum={product.minimumQuantity ?? 1}
          maximum={product.stock}
          step={product.quantityStep}
          error={error}
          onChange={(value) => {
            setDraft(value);
            updateQuantity(product.id, Number(value));
          }}
        />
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
