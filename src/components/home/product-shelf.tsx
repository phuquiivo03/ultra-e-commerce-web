import { ProductGrid } from "@/components/home/product-grid";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import Link from "next/link";

export function ProductShelf({
  products,
  query = "",
  category = "Tất cả",
  brand = "",
}: {
  products: Product[];
  query?: string;
  category?: string;
  brand?: string;
}) {
  const normalize = (value: string) =>
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLocaleLowerCase("vi");
  const keywords = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const matches = products.filter((product) => {
    const searchable = normalize(
      [
        product.name,
        product.brand,
        product.category,
        product.sku,
        ...(product.specifications ?? []),
      ].join(" "),
    );
    return (
      keywords.every((keyword) => searchable.includes(keyword)) &&
      (!brand || product.brand === brand)
    );
  });
  const filtered = query || category !== "Tất cả" || brand;
  return (
    <section
      aria-labelledby="new-arrivals-title"
      className={`section section--products container${filtered ? " section--filtered" : ""}`}
      id="san-pham-moi"
    >
      <div className="section-heading">
        <div>
          <h2 id="new-arrivals-title">
            {filtered ? (
              "Kết quả tìm sản phẩm"
            ) : (
              <>
                Sản phẩm <span>nổi bật</span>
              </>
            )}
          </h2>
          {query || brand ? (
            <p className="section-heading__description">
              {query ? `Từ khóa: “${query}”` : null}
              {query && brand ? " · " : null}
              {brand}
            </p>
          ) : null}
        </div>
        <Link className="text-link" href="/#san-pham-moi">
          Xem tất cả <Icon name="arrow-right" size={17} />
        </Link>
      </div>
      <ProductGrid
        products={matches}
        selectedCategory={category}
        query={query}
        brand={brand}
      />
    </section>
  );
}
