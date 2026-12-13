import type { IconName } from "@/components/ui/icon";
import type { Product, PurchaseRules } from "@/data/storefront";

export type CatalogFamily = "development" | "sensors" | "power" | "accessories";
export type CatalogOrigin = "original" | "compatible" | "unverified";
export type SpecificationValue = string | number | boolean | string[] | number[];

export interface CatalogCategory {
  databaseId?: string;
  id: string;
  slug: string;
  name: string;
  parentId?: string;
  eyebrow: string;
  description: string;
  icon: IconName;
  family?: CatalogFamily;
}

export interface CatalogVariant extends PurchaseRules {
  options?: Record<string, string>;
  id: string;
  label: string;
  sku?: string;
  mpn?: string;
  price: number;
  originalPrice?: number;
  stock: number;
}

// Frontend view model. The existing homepage Product remains usable as-is.
export interface CatalogProduct extends Product {
  slug: string;
  categoryId: string;
  origin: CatalogOrigin;
  comparisonGroup: CatalogFamily | "shields";
  technicalSpecs: Record<string, SpecificationValue>;
  variants?: CatalogVariant[];
  createdAt: string;
  popularity: number;
}

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterDefinition {
  key: string;
  label: string;
  options: FilterOption[];
}

export interface CatalogFilters {
  inStock: boolean;
  minPrice: string;
  maxPrice: string;
  selected: Record<string, string[]>;
}

export type CatalogSort =
  "relevance" | "newest" | "popular" | "price_asc" | "price_desc" | "name_asc";
export interface CatalogState {
  filters: CatalogFilters;
  subcategory: string;
  query: string;
  sort: CatalogSort;
  page: number;
  view: "grid" | "list";
}
