import { ProductIllustration } from "@/components/product-illustration";
import { Icon } from "@/components/ui/icon";
import { products } from "@/data/storefront";
import { getCategoryTree } from "@/data/category-tree";
import { CategoryNavigation } from "@/components/category-navigation";

const featuredProduct = products[0];

export function HeroSection() {
  return (
    <section aria-label="Khám phá Mạch Ultra" className="hero-layout container">
      <CategoryNavigation categories={getCategoryTree()} variant="sidebar" />

      <div className="hero-panel">
        <div className="hero-panel__copy">
          <p className="hero-kicker">LINH KIỆN NHỎ. KHẢ NĂNG LỚN.</p>
          <h1>
            Muốn build cái lol gì,
            <br />
            thì bơi vào <em>đây.</em>
          </h1>
          <p className="hero-panel__description">
            Linh kiện điện tử, thiết bị và công cụ Super Vip Pro F**king Max, Ultra,
            Exclusive, Premium SSS Limited Edition cho mọi dự án sáng tạo của bro.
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
              art={featuredProduct.art}
              image={featuredProduct.image}
              compact
            />
          </div>
          <div className="hero-visual__caption">
            <strong>{featuredProduct.specifications?.[0]}</strong>
            <span>{featuredProduct.specifications?.slice(1).join(" · ")}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
