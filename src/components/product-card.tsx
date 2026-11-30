import type { Product } from "@/data/storefront";
import { ProductIllustration } from "@/components/product-illustration";
import { ProductCardControls } from "@/components/product-card-controls";
import { Icon } from "@/components/ui/icon";
import { ProductPreviewButton } from "@/components/storefront-interactions";
import { currency } from "@/lib/format";

type ProductCardProps = {
  product: Product;
};

export function ProductCard({ product }: ProductCardProps) {
  return (
    <article className="product-card">
      <div className="product-card__visual">
        {product.oldPrice && product.oldPrice > product.price ? (
          <span className="product-card__badge">
            −{Math.round((1 - product.price / product.oldPrice) * 100)}%
          </span>
        ) : null}
        <ProductPreviewButton
          product={product}
          className="product-card__image-link"
        >
          <ProductIllustration art={product.art} />
        </ProductPreviewButton>
      </div>
      <div className="product-card__body">
        <p className="eyebrow product-card__brand">{product.brand}</p>
        <h3 className="product-card__title">
          <ProductPreviewButton
            product={product}
            className="product-card__title-link"
          >
            {product.name}
          </ProductPreviewButton>
        </h3>
        {product.sku ? (
          <p className="product-card__sku">SKU: {product.sku}</p>
        ) : null}
        {product.specifications?.length ? (
          <p className="product-card__specs">
            {product.specifications.join(" · ")}
          </p>
        ) : null}
        <div className="product-card__price-row">
          <strong className="product-card__price">
            {currency.format(product.price)}
          </strong>
          {product.oldPrice ? (
            <del>{currency.format(product.oldPrice)}</del>
          ) : null}
        </div>
        {product.stock !== undefined ? (
          <p
            className={`product-card__stock${product.stock === 0 ? " is-empty" : ""}`}
          >
            <Icon name={product.stock > 0 ? "check" : "minus"} size={14} />
            {product.stock > 0 ? "Còn hàng" : "Hết hàng"}
          </p>
        ) : null}
        <ProductCardControls product={product} />
      </div>
    </article>
  );
}
