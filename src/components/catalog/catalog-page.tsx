import { Suspense } from "react";
import { CollectionBanner } from "@/components/collection-banner";
import { Breadcrumb } from "@/components/breadcrumb";
import {
  getCategoryAncestors,
  catalogCategoryHref,
} from "@/data/catalog/mock-categories";
import { productDetailFixtures } from "@/data/product-detail/fixtures";
import type { CatalogCategory } from "@/data/catalog/types";
import { productsInCategory } from "@/lib/catalog";
import { CatalogClient } from "./catalog-client";
import { ProductGridSkeleton } from "./product-list-states";

export function CatalogPage({ category }: { category: CatalogCategory }) {
  const ancestors = getCategoryAncestors(category);
  const products = productsInCategory(productDetailFixtures, category.id);
  return (
    <main id="main-content" className="catalog-page container">
      <Breadcrumb
        items={[
          { label: "Trang chủ", href: "/" },
          ...ancestors.map((parent) => ({
            label: parent.name,
            href: catalogCategoryHref(parent),
          })),
          { label: category.name },
        ]}
      />
      <CollectionBanner
        id="catalog-title"
        eyebrow={category.eyebrow}
        title="Khám phá"
        highlight={`${category.id === "all" ? "linh kiện" : category.name}.`}
        description={category.description}
      />
      <Suspense
        fallback={
          <div className="catalog-loading">
            <ProductGridSkeleton />
          </div>
        }
      >
        <CatalogClient
          key={category.id}
          category={category}
          products={products}
        />
      </Suspense>
      <CollectionBanner
        id="catalog-support-title"
        title="Chưa biết chọn"
        highlight="linh kiện nào?"
        description="Tìm linh kiện phù hợp cho dự án của bạn với sự hỗ trợ kỹ thuật."
        level={2}
        action={{ label: "Hỏi kỹ thuật", href: "#footer" }}
      />
    </main>
  );
}
