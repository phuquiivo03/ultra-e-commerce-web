import Link from "next/link";
import type { ReactNode } from "react";
import { ProductIllustration } from "@/components/product-illustration";
import type { Product } from "@/data/storefront";

export function ShoppingProductRow({
  product,
  className,
  leading,
  details,
  children,
  onProductClick,
}: {
  product: Product;
  className: string;
  leading?: ReactNode;
  details?: ReactNode;
  children: ReactNode;
  onProductClick?: () => void;
}) {
  return (
    <article className={`shopping-product-row hover-shadow-blue ${className}`}>
      {leading}
      <div className="shopping-product-row__image">
        <ProductIllustration
          art={product.art}
          image={product.image}
          label={product.name}
          placeholder={!product.image}
        />
      </div>
      <div className="shopping-product-row__identity">
        <Link
          className="shopping-product-link"
          href={product.detailHref ?? "/products"}
          onClick={onProductClick}
        >
          {product.name}
        </Link>
        {product.sku ? <small>SKU: {product.sku}</small> : null}
        {product.variantLabel ? (
          <small>Phiên bản: {product.variantLabel}</small>
        ) : null}
        {details}
      </div>
      {children}
    </article>
  );
}
