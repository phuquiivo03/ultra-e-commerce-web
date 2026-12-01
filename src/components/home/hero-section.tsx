import { ProductIllustration } from "@/components/product-illustration";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import type { CategoryNode } from "@/data/category-tree";

import { CategoryNavigation } from "@/components/category-navigation";

export function HeroSection({
  featuredProduct,
  categories,
}: {
  featuredProduct?: Product;
  categories: CategoryNode[];
}) {
  return (
    <section aria-label="Khám phá Mạch Ultra" className="hero-layout container">
      <CategoryNavigation categories={categories} variant="sidebar" />

      <div className="hero-panel">
        <div className="hero-panel__copy">
          <p className="hero-kicker">LINH KIỆN NHỎ. KHẢ NĂNG LỚN.</p>
          <h1>
            Muốn build cái lol gì,
            <br />
            thì bơi vào <em>đây.</em>
          </h1>
          <p className="hero-panel__description">
            Linh kiện điện tử, thiết bị và công cụ Super Vip Pro F**king Max,
            Ultra, Exclusive, Premium SSS Limited Edition cho mọi dự án sáng tạo
            của bro.
          </p>
          <div className="hero-panel__actions">
            <a className="button button--light" href="#san-pham-moi">
              Mua linh kiện <Icon name="arrow-right" size={17} />
            </a>
          </div>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="hero-visual__board">
            <ProductIllustration
              art={featuredProduct?.art ?? "controller"}
              image={featuredProduct?.image ?? ""}
              compact
            />
          </div>
          <div className="hero-visual__caption">
            <strong>{featuredProduct?.specifications?.[0]}</strong>
            <span>{featuredProduct?.specifications?.slice(1).join(" · ")}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
