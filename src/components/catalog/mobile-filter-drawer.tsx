"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  CatalogFilters,
  CatalogProduct,
  FilterDefinition,
} from "@/data/catalog/types";
import {
  emptyCatalogFilters,
  filterCatalogProducts,
  getFacetCounts,
  validatePriceRange,
} from "@/lib/catalog";
import { CatalogDialog } from "./catalog-dialog";
import { ProductFilterSidebar } from "./product-filter-sidebar";

export function MobileFilterDrawer({
  filters,
  serverCounts,
  definitions,
  products,
  query,
  onClose,
  onApply,
}: {
  filters: CatalogFilters;
  serverCounts?: Record<string, Record<string, number>>;
  definitions: FilterDefinition[];
  products: CatalogProduct[];
  query: string;
  onClose: () => void;
  onApply: (filters: CatalogFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const counts = useMemo(
    () => getFacetCounts(products, draft, definitions, query),
    [products, draft, definitions, query],
  );
  const total = useMemo(
    () => filterCatalogProducts(products, draft, query).length,
    [products, draft, query],
  );
  const error = validatePriceRange(draft.minPrice, draft.maxPrice);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (media.matches) onClose();
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, [onClose]);
  return (
    <CatalogDialog
      title="Lọc sản phẩm"
      onClose={onClose}
      className="catalog-filter-drawer"
    >
      <div className="catalog-filter-drawer__body">
        <ProductFilterSidebar
          filters={draft}
          definitions={definitions}
          counts={serverCounts ?? counts}
          onChange={setDraft}
          draftMode
        />
      </div>
      <div className="catalog-filter-drawer__footer">
        <button
          className="button catalog-secondary-button"
          onClick={() => setDraft(emptyCatalogFilters())}
          type="button"
        >
          Xóa tất cả
        </button>
        <button
          className="button button--primary"
          disabled={Boolean(error)}
          onClick={() => {
            onApply(draft);
            onClose();
          }}
          type="button"
        >
          Áp dụng {serverCounts ? "" : `(${total})`}
        </button>
      </div>
    </CatalogDialog>
  );
}
