import type { Product } from "@/data/storefront";

import { ProductIllustration } from "@/components/product-illustration";
import { ProductBadge } from "@/components/product-badge";
import { ProductCardControls } from "@/components/product-card-controls";
import { Icon } from "@/components/ui/icon";
import { currency } from "@/lib/format";
import Link from "next/link";
import type { ReactNode } from "react";

type ProductCardProps = {
  product: Product;
  actions?: ReactNode;
  technicalDetails?: ReactNode;
  layout?: "grid" | "list";
};

export function ProductCard({
  product: inputProduct,
  actions,
  technicalDetails,
  layout = "grid",
}: ProductCardProps) {
  const product = inputProduct;
  const href = product.detailHref ?? `/products?q=${encodeURIComponent(product.sku ?? product.name)}`;
  const lowStock =
    product.availability === "in-stock" &&
    product.stock !== undefined &&
    product.stock > 0 &&
    product.stock <= 5;
  return (
    <article
      className={`product-card${layout === "list" ? " product-card--list" : ""}`}
    >
      <div className="product-card__visual">
        {product.tags?.length || product.availability === "out-of-stock" ? (
          <div className="product-card__badges">
            {product.tags?.map((tag, index) => <ProductBadge key={tag} label={tag} attached={index === 0} />)}
            {product.availability === "out-of-stock" ? <ProductBadge label="Hết hàng" muted /> : null}
          </div>
        ) : null}
        <Link
          href={href}
          className="product-card__image-link"
          aria-label={`Xem ${product.name}`}
        >
          <ProductIllustration
            art={product.art}
            image={product.image}
            label={
              product.image
                ? product.name
                : `Ảnh đang cập nhật: ${product.name}`
            }
            placeholder={!product.image}
          />
        </Link>
      </div>
      <div className="product-card__body">
        {/* <p className="eyebrow product-card__brand">{product.brand}</p> */}
        <h3 className="product-card__title">
          <Link href={href} className="product-card__title-link">
            {product.name}
          </Link>
        </h3>
        {product.sku ? (
          <p className="product-card__sku">SKU: {product.sku}</p>
        ) : null}
        {product.databaseId && !product.dataVerified ? <p className="product-card__sku">Dữ liệu phát triển · chưa xác minh</p> : null}
        {product.specifications?.length ? (
          <p className="product-card__specs">
            {product.specifications.join(" · ")}
          </p>
        ) : null}
        {technicalDetails}
        <div className="product-card__price-row">
          <strong className="product-card__price">
            {currency.format(product.price)}
            {product.priceMax && product.priceMax > product.price
              ? ` – ${currency.format(product.priceMax)}`
              : null}
          </strong>
          {product.originalPrice &&
          product.originalPrice > product.price &&
          !product.priceMax ? (
            <del>{currency.format(product.originalPrice)}</del>
          ) : null}
        </div>
        {product.availability ? (
          <p
            className={`product-card__stock${product.availability === "out-of-stock" ? " is-empty" : ""}`}
          >
            <Icon
              name={product.availability === "in-stock" ? "check" : "minus"}
              size={14}
            />
            {product.availability === "out-of-stock"
              ? "Hết hàng"
              : lowStock
                ? "Sắp hết hàng"
                : "Còn hàng"}
          </p>
        ) : null}
        {actions ?? <ProductCardControls product={product} />}
      </div>
    </article>
  );
}
