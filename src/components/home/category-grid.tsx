import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";
import Link from "next/link";

export function CategoryGrid({
  collections,
}: {
  collections: { name: string; detail: string; icon: IconName; href: string }[];
}) {
  return (
    <section
    style={{
      marginBottom: "10px"
    }}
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
        {collections.map((collection) => (
          <Link
            className="category-card"
            href={collection.href}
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
