import { TechnicalGuides } from "@/components/home/technical-guides";
import { BrandStrip } from "@/components/home/brand-strip";
import { CategoryGrid } from "@/components/home/category-grid";
import { HeroSection } from "@/components/home/hero-section";
import { LabFeature } from "@/components/home/lab-feature";
import { ProductShelf } from "@/components/home/product-shelf";
import { ServiceStrip } from "@/components/home/service-strip";
import { ProductCard } from "@/components/product-card";
import { Icon } from "@/components/ui/icon";
import { categoryHref, products } from "@/data/storefront";
import Link from "next/link";

type SearchParams = {
  q?: string | string[];
  category?: string | string[];
  brand?: string | string[];
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const single = (value: string | string[] | undefined) =>
    typeof value === "string" ? value : "";
  const sensorProducts = products.filter(
    (product) => product.category === "Cảm biến",
  );
  return (
    <main id="main-content">
      <HeroSection />
      <ServiceStrip />
      <ProductShelf
        query={single(params.q)}
        category={single(params.category) || "Tất cả"}
        brand={single(params.brand)}
      />
      <CategoryGrid />
      <section aria-labelledby="sensors-title" className="section container">
        <div className="section-heading">
          <div>
            <h2 id="sensors-title">
              Cảm biến & <span>kết nối</span>
            </h2>
            <p className="section-heading__description">
              Thu thập dữ liệu, kết nối những ý tưởng.
            </p>
          </div>
          <Link className="text-link" href={categoryHref("Cảm biến")}>
            Xem tất cả <Icon name="arrow-right" size={17} />
          </Link>
        </div>
        <div className="product-grid product-grid--collection">
          {sensorProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
      <LabFeature />
      <BrandStrip />
      <TechnicalGuides />
    </main>
  );
}
