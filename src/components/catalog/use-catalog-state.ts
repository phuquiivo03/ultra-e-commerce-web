"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  filterCatalogProducts,
  getFilterDefinitions,
  paginateCatalogProducts,
  parseCatalogSearch,
  productsInCategory,
  serializeCatalogState,
  sortCatalogProducts,
} from "@/lib/catalog";
import type {
  CatalogCategory,
  CatalogProduct,
  CatalogState,
} from "@/data/catalog/types";
import { getCategoryChildren } from "@/data/catalog/mock-categories";

const locationChange = "catalog:location-change";
function subscribeToLocation(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(locationChange, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(locationChange, listener);
  };
}
function readSearch() {
  return window.location.search.slice(1);
}

export function useCatalogState(
  category: CatalogCategory,
  products: CatalogProduct[],
) {
  const params = useSearchParams();
  const pathname = usePathname();
  const search = useSyncExternalStore(subscribeToLocation, readSearch, () =>
    params.toString(),
  );
  const baseProducts = useMemo(
    () => productsInCategory(products, category.id),
    [products, category.id],
  );
  const definitions = useMemo(() => {
    const subcategory = getCategoryChildren(category.id).find(
      (child) => child.id === new URLSearchParams(search).get("category"),
    );
    return getFilterDefinitions(
      subcategory ?? category,
      subcategory
        ? productsInCategory(baseProducts, subcategory.id)
        : baseProducts,
    );
  }, [category, baseProducts, search]);
  const result = useMemo(() => {
    const parsed = parseCatalogSearch(
      new URLSearchParams(search),
      category,
      definitions,
    );
    const categoryProducts = parsed.subcategory
      ? productsInCategory(baseProducts, parsed.subcategory)
      : baseProducts;
    const matched = filterCatalogProducts(
      categoryProducts,
      parsed.filters,
      parsed.query,
    );
    const sorted = sortCatalogProducts(matched, parsed.sort);
    const pagination = paginateCatalogProducts(sorted, parsed.page);
    const state = { ...parsed, page: pagination.page };
    return {
      state,
      categoryProducts,
      pagination,
      canonical: serializeCatalogState(state),
    };
  }, [search, category, definitions, baseProducts]);

  // The URL is the only committed browsing state. The external store updates
  // controlled inputs synchronously, while Next also observes native history.
  useEffect(() => {
    if (readSearch() === search && search !== result.canonical) {
      window.history.replaceState(
        null,
        "",
        `${pathname}${result.canonical ? `?${result.canonical}` : ""}`,
      );
      window.dispatchEvent(new Event(locationChange));
    }
  }, [search, result.canonical, pathname]);

  function href(patch: Partial<CatalogState>) {
    const next = { ...result.state, ...patch, page: patch.page ?? 1 };
    const query = serializeCatalogState(next);
    return `${pathname}${query ? `?${query}` : ""}`;
  }

  function update(patch: Partial<CatalogState>) {
    const next = href(patch);
    if (`${pathname}${search ? `?${search}` : ""}` !== next) {
      window.history.pushState(null, "", next);
      window.dispatchEvent(new Event(locationChange));
    }
  }

  return { ...result, baseProducts, definitions, update, href };
}
