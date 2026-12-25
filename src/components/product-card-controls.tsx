"use client";

import Link from "next/link";
import { CartQuantity } from "@/components/shopping/cart-quantity";
import type { CatalogProduct } from "@/data/catalog/types";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import { useStorefront } from "@/components/storefront-interactions";
import { sameFavoriteProduct } from "@/lib/shopping";
import type { ReactNode } from "react";

type ProductCardControlsProps = {
  product: Product;
  onPurchase?: () => void;
  purchaseLabel?: string;
  secondaryAction?: ReactNode;
};

export function ProductCardFavorite({ product }: { product: Product }) {
  const { favorites, toggleFavorite } = useStorefront();
  const isFavorite = favorites.some((item) => sameFavoriteProduct(item, product));
  const productName = product.name;

  return (
    <button
      aria-label={
        isFavorite
          ? `Bỏ ${productName} khỏi yêu thích`
          : `Thêm ${productName} vào yêu thích`
      }
      aria-pressed={isFavorite}
      className={`icon-button product-card__favorite${isFavorite ? " is-active" : ""}`}
      onClick={() => toggleFavorite(product)}
      type="button"
    >
      <Icon name="heart" size={18} />
    </button>
  );
}

export function ProductCardControls({
  product,
  onPurchase,
  purchaseLabel,
  secondaryAction,
}: ProductCardControlsProps) {
  const { cart, ready, requestAddToCart } = useStorefront();
  const line = cart.find((item) => item.product.id === product.id);
  const hasVariants =
    product.requiresVariantSelection ||
    Boolean(
      (product as CatalogProduct).variants?.length && !product.variantLabel,
    );
  const isAdded = Boolean(line);
  const productName = product.name;

  return (
    <div className="product-card__controls">
      {secondaryAction}
      {hasVariants && product.detailHref && !onPurchase ? (
        <Link
          className="button button--small product-card__add"
          href={product.detailHref}
        >
          Chọn phiên bản
        </Link>
      ) : line && !hasVariants ? (
        <div className="product-card-quantity">
          <CartQuantity item={line} allowRemove />
        </div>
      ) : (
        <button
          aria-haspopup={hasVariants ? "dialog" : undefined}
          aria-label={
            purchaseLabel
              ? `${purchaseLabel}: ${productName}`
              : `Thêm ${productName} vào giỏ`
          }
          disabled={
            !ready ||
            product.availability === "out-of-stock" ||
            product.stock === 0
          }
          className={`button button--small product-card__add${isAdded ? " is-added" : ""}`}
          onClick={(event) => {
            event.currentTarget.focus();
            if (onPurchase) onPurchase();
            else requestAddToCart(product);
          }}
          type="button"
        >
          {isAdded ? (
            <Icon name="check" size={16} />
          ) : (
            <Icon name="plus" size={16} />
          )}
          <span>
            {product.availability === "out-of-stock" || product.stock === 0
              ? "Hết hàng"
              : (purchaseLabel ?? (isAdded ? "Thêm nữa" : "Thêm vào giỏ"))}
          </span>
        </button>
      )}
    </div>
  );
}
