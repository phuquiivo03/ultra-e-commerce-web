"use client";
import { ProductListErrorState } from "@/components/catalog/product-list-states";

export default function CatalogError({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="container catalog-page">
      <ProductListErrorState onRetry={reset} />
    </main>
  );
}
