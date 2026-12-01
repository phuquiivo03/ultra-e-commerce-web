import { Suspense } from "react";
import Link from "next/link";
import { CollectionBanner } from "@/components/collection-banner";
import { Icon } from "@/components/ui/icon";
import {
  getCategoryAncestors,
  catalogCategoryHref,
} from "@/data/catalog/mock-categories";
import { mockCatalogProducts } from "@/data/catalog/mock-products";
import type { CatalogCategory } from "@/data/catalog/types";
import { productsInCategory } from "@/lib/catalog";
import { CatalogClient } from "./catalog-client";
import { ProductGridSkeleton } from "./product-list-states";

export function CatalogPage({ category }: { category: CatalogCategory }) {
  const ancestors = getCategoryAncestors(category);
  const products = productsInCategory(mockCatalogProducts, category.id);
  return (
    <main id="main-content" className="catalog-page container">
      <nav className="catalog-breadcrumb" aria-label="Đường dẫn">
        <ol>
          <li>
            <Link href="/">Trang chủ</Link>
          </li>
          {ancestors.map((parent) => (
            <li key={parent.id}>
              <Icon name="chevron-right" size={12} />
              <Link href={catalogCategoryHref(parent)}>{parent.name}</Link>
            </li>
          ))}
          <li>
            <Icon name="chevron-right" size={12} />
            <span aria-current="page">{category.name}</span>
          </li>
        </ol>
      </nav>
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
