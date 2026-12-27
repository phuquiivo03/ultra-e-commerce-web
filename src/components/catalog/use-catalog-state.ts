"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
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

import type { ServerCatalog } from "@/lib/catalog/queries";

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
  server: ServerCatalog | undefined,
  initialSearch: string,
) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSyncExternalStore(subscribeToLocation, readSearch, () =>
    initialSearch,
  );
  const baseProducts = useMemo(
    () => (server ? products : productsInCategory(products, category.id)),
    [products, category.id, server],
  );
  const definitions = useMemo(() => {
    if (server) return server.definitions;
    const subcategory = getCategoryChildren(category.id).find(
      (child) => child.id === new URLSearchParams(search).get("category"),
    );
    return getFilterDefinitions(
      subcategory ?? category,
      subcategory
        ? productsInCategory(baseProducts, subcategory.id)
        : baseProducts,
    );
  }, [category, baseProducts, search, server]);
  const result = useMemo(() => {
    if (server)
      return {
        state: server.state,
        categoryProducts: products,
        pagination: {
          pageSize: 12,
          products,
          page: server.state.page,
          total: server.total,
          totalPages: Math.max(1, Math.ceil(server.total / 12)),
        },
        canonical: serializeCatalogState(server.state),
      };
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
  }, [search, category, definitions, baseProducts, server, products]);

  // The URL is the only committed browsing state. The external store updates
  // controlled inputs synchronously, while Next also observes native history.
  useEffect(() => {
    if (!server && readSearch() === search && search !== result.canonical) {
      window.history.replaceState(
        null,
        "",
        `${pathname}${result.canonical ? `?${result.canonical}` : ""}`,
      );
      window.dispatchEvent(new Event(locationChange));
    }
  }, [search, result.canonical, pathname, server]);

  function href(patch: Partial<CatalogState>) {
    const next = { ...result.state, ...patch, page: patch.page ?? 1 };
    const query = serializeCatalogState(next);
    return `${pathname}${query ? `?${query}` : ""}`;
  }

  function update(patch: Partial<CatalogState>) {
    const next = href(patch);
    if (`${pathname}${search ? `?${search}` : ""}` !== next) {
      if (server) {
        if (
          patch.subcategory !== undefined &&
          patch.subcategory !== result.state.subcategory
        ) {
          // Let the server resolve the rewrite between cached and filtered listings.
          window.location.assign(next);
          return;
        }
        router.push(next, { scroll: false });
        return;
      }
      window.history.pushState(null, "", next);
      window.dispatchEvent(new Event(locationChange));
    }
  }

  return { ...result, baseProducts, definitions, update, href };
}
