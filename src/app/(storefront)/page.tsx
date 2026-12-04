import { TechnicalGuides } from "@/components/home/technical-guides";
import { BrandStrip } from "@/components/home/brand-strip";
import { CategoryGrid } from "@/components/home/category-grid";
import { HeroSection } from "@/components/home/hero-section";
import { LabFeature } from "@/components/home/lab-feature";
import { ProductShelf } from "@/components/home/product-shelf";
import { ServiceStrip } from "@/components/home/service-strip";
import { EmailTestForm } from "@/components/home/email-test-form";
import { ProductCard } from "@/components/product-card";
import { Icon } from "@/components/ui/icon";
import { categoryHref } from "@/data/storefront";
import Link from "next/link";
import {
  storefrontCatalog,
  storefrontCategories,
  searchParams as queryParams,
} from "@/lib/catalog/source";
import { categoryTree } from "@/lib/catalog/queries";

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
  const [catalog, sensors, categories] = await Promise.all([
    storefrontCatalog("", queryParams({ q: params.q, brand: params.brand })),
    storefrontCatalog("sensors", new URLSearchParams()),
    storefrontCategories(),
  ]);
  const products = catalog?.products ?? [];
  const sensorProducts = sensors?.products ?? [];
  return (
    <main id="main-content">
      <HeroSection
        featuredProduct={products[0]}
        categories={categoryTree(categories)}
      />
      <ServiceStrip />
      {/* {process.env.NODE_ENV === "development" && process.env.VERCEL !== "1" ? (
        <EmailTestForm />
      ) : null} */}
      <ProductShelf
        products={products}
        query={single(params.q)}
        category={single(params.category) || "Tất cả"}
        brand={single(params.brand)}
      />
      <CategoryGrid
        collections={categories
          .filter((c) => c.parentId === "all")
          .map((c) => ({
            name: c.name,
            detail: c.description,
            icon: c.icon,
            href: `/products/${c.slug}`,
          }))}
      />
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
