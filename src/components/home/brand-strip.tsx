import { Icon } from "@/components/ui/icon";
import { brands } from "@/data/storefront";
import Link from "next/link";

export function BrandStrip() {
  return (
    <section
      aria-labelledby="brands-title"
      className="brand-strip container"
      id="thuong-hieu"
    >
      <div className="brand-strip__intro">
        <h2 id="brands-title">Thương hiệu</h2>
      </div>
      <div className="brand-strip__list">
        {brands.map((brand, index) => (
          <Link
            href={`/?brand=${encodeURIComponent(brand)}#san-pham-moi`}
            key={brand}
            className={`brand-wordmark brand-wordmark--${index + 1}`}
          >
            <span>
              {brand === "Raspberry Pi" ? <Icon name="cpu" size={17} /> : null}
              {brand}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
