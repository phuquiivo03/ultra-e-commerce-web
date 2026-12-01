"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import { useStorefront } from "@/components/storefront-interactions";
import type { ReactNode } from "react";

type ProductCardControlsProps = {
  product: Product;
  onPurchase?: () => void;
  purchaseLabel?: string;
  secondaryAction?: ReactNode;
};

export function ProductCardControls({
  product,
  onPurchase,
  purchaseLabel,
  secondaryAction,
}: ProductCardControlsProps) {
  const { cart, favorites, requestAddToCart, toggleFavorite } = useStorefront();
  const isFavorite = favorites.some((item) => item.id === product.id);
  const isAdded = cart.some((item) => item.product.id === product.id);
  const productName = product.name;

  return (
    <div className="product-card__controls">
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
      {secondaryAction}
      {product.requiresVariantSelection && product.detailHref && !onPurchase ? (
        <Link
          className="button button--small product-card__add"
          href={product.detailHref}
        >
          Chọn phiên bản
        </Link>
      ) : (
        <button
          aria-haspopup="dialog"
          aria-label={
            purchaseLabel
              ? `${purchaseLabel}: ${productName}`
              : `Thêm ${productName} vào giỏ`
          }
          disabled={
            product.availability === "out-of-stock" || product.stock === 0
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
