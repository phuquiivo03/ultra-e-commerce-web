import { Icon } from "@/components/ui/icon";
import { categoryHref, categories } from "@/data/storefront";
import Link from "next/link";

export function CategoryGrid() {
  return (
    <section
      aria-labelledby="categories-title"
      className="section section--categories container"
      id="danh-muc"
    >
      <div className="section-heading">
        <div>
          <h2 id="categories-title">
            Khám phá theo <span>danh mục</span>
          </h2>
        </div>
        <a className="text-link" href="#san-pham-moi">
          Tất cả danh mục <Icon name="arrow-right" size={17} />
        </a>
      </div>
      <div className="category-grid">
        {categories.map((collection) => (
          <Link
            className="category-card"
            href={categoryHref(collection.filter)}
            key={collection.name}
          >
            <span className="category-card__art">
              <Icon name={collection.icon} size={25} />
            </span>
            <span className="category-card__copy">
              <strong>{collection.name}</strong>
              <small>{collection.detail}</small>
            </span>
            <span className="category-card__arrow">
              <Icon name="arrow-up-right" size={17} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
