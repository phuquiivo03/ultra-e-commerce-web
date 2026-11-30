import type { Product } from "@/data/storefront";
import { categories } from "@/data/storefront";
import { ProductCard } from "@/components/product-card";
import Link from "next/link";

const filters = [
  "Tất cả",
  ...new Set(categories.map((category) => category.filter)),
];

type ProductGridProps = {
  products: Product[];
  selectedCategory?: string;
  query?: string;
  brand?: string;
};

export function ProductGrid({
  products,
  selectedCategory = "Tất cả",
  query = "",
  brand = "",
}: ProductGridProps) {
  const visibleProducts =
    selectedCategory === "Tất cả"
      ? products
      : products.filter((product) => product.category === selectedCategory);

  return (
    <>
      <nav className="product-filters" aria-label="Lọc sản phẩm theo danh mục">
        {filters.map((filter) => {
          const params = new URLSearchParams();
          if (filter !== "Tất cả") params.set("category", filter);
          if (query) params.set("q", query);
          if (brand) params.set("brand", brand);
          return (
            <Link
              aria-current={filter === selectedCategory ? "true" : undefined}
              className={`product-filters__tab${filter === selectedCategory ? " is-active" : ""}`}
              key={filter}
              href={`/?${params.toString()}#san-pham-moi`}
            >
              {filter}
            </Link>
          );
        })}
      </nav>
      <div className="product-grid">
        {visibleProducts.length > 0 ? (
          visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))
        ) : (
          <div className="product-grid__empty">
            <p>Chưa có sản phẩm phù hợp. Thử từ khóa hoặc danh mục khác.</p>
            <Link className="text-link" href="/#san-pham-moi">
              Xem tất cả sản phẩm
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
