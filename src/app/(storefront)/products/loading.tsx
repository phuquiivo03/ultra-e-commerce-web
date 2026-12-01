import { ProductGridSkeleton } from "@/components/catalog/product-list-states";

export default function CatalogLoading() {
  return (
    <main id="main-content" className="container catalog-page catalog-loading">
      <ProductGridSkeleton />
    </main>
  );
}
