import {
  getCategoryChildren,
  getCategoryDescendants,
} from "@/data/catalog/mock-categories";
import {
  originLabels,
  PAGE_SIZE,
  priceRanges,
  sortOptions,
  technicalColumns,
} from "@/data/catalog/mock-filter-config";
import type {
  CatalogCategory,
  CatalogFilters,
  CatalogProduct,
  CatalogSort,
  CatalogState,
  FilterDefinition,
  SpecificationValue,
} from "@/data/catalog/types";

export function emptyCatalogFilters(): CatalogFilters {
  return { inStock: false, minPrice: "", maxPrice: "", selected: {} };
}

export function specificationText(value: SpecificationValue | undefined) {
  if (value === undefined || value === "") return "Chưa có dữ liệu";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  return Array.isArray(value) ? value.join(" · ") : String(value);
}

export function productsInCategory(
  products: CatalogProduct[],
  categoryId: string,
) {
  const ids = new Set(getCategoryDescendants(categoryId));
  return products.filter((product) => ids.has(product.categoryId));
}

function specificationValues(value: SpecificationValue | undefined): string[] {
  return value === undefined
    ? []
    : Array.isArray(value)
      ? value.map(String)
      : [String(value)];
}

export function getFilterDefinitions(
  category: CatalogCategory,
  products: CatalogProduct[],
): FilterDefinition[] {
  const brands = [...new Set(products.map((product) => product.brand))].sort(
    (a, b) => a.localeCompare(b, "vi"),
  );
  const origins = [...new Set(products.map((product) => product.origin))];
  const technical = category.family ? technicalColumns[category.family] : [];
  return [
    {
      key: "price",
      label: "Khoảng giá",
      options: priceRanges.map(({ label, value }) => ({ label, value })),
    },
    {
      key: "brand",
      label: "Thương hiệu",
      options: brands.map((value) => ({ value, label: value })),
    },
    {
      key: "origin",
      label: "Nguồn gốc sản phẩm",
      options: origins.map((value) => ({ value, label: originLabels[value] })),
    },
    ...technical
      .map(({ key, label }) => {
        const values = [
          ...new Set(
            products.flatMap((product) =>
              specificationValues(product.technicalSpecs[key]),
            ),
          ),
        ];
        values.sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
        return {
          key,
          label,
          options: values.map((value) => ({ value, label: value })),
        };
      })
      .filter((definition) => definition.options.length > 0),
  ];
}

function priceParameter(raw: string | null) {
  if (!raw?.trim()) return "";
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 ? String(value) : "";
}

export function validatePriceRange(min: string, max: string) {
  if (
    (min && priceParameter(min) === "") ||
    (max && priceParameter(max) === "")
  )
    return "Giá phải là số nguyên không âm.";
  if (min && max && Number(min) > Number(max))
    return "Giá tối thiểu phải nhỏ hơn hoặc bằng giá tối đa.";
  return "";
}

export function parseCatalogSearch(
  params: URLSearchParams,
  category: CatalogCategory,
  definitions: FilterDefinition[],
  categories?: CatalogCategory[],
): CatalogState {
  const selected: Record<string, string[]> = {};
  for (const definition of definitions) {
    const allowed = new Set(definition.options.map((option) => option.value));
    const values = [
      ...new Set(
        params.getAll(definition.key).filter((value) => allowed.has(value)),
      ),
    ].sort();
    if (values.length) selected[definition.key] = values;
  }
  let minPrice = priceParameter(params.get("min"));
  let maxPrice = priceParameter(params.get("max"));
  if (validatePriceRange(minPrice, maxPrice)) {
    minPrice = "";
    maxPrice = "";
  }
  if (minPrice || maxPrice) delete selected.price;
  const sort = params.get("sort");
  const page = Number(params.get("page") ?? 1);
  const subcategory = params.get("category") ?? "";
  return {
    filters: {
      selected,
      inStock: params.get("stock") === "1",
      minPrice,
      maxPrice,
    },
    subcategory: (categories ? categories.filter(c=>c.parentId===category.id) : getCategoryChildren(category.id)).some(
      (child) => child.id === subcategory,
    )
      ? subcategory
      : "",
    query: (params.get("q") ?? "").trim().slice(0, 160),
    sort: sortOptions.some((option) => option.value === sort)
      ? (sort as CatalogSort)
      : "relevance",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    view: params.get("view") === "list" ? "list" : "grid",
  };
}

export function serializeCatalogState(state: CatalogState) {
  const params = new URLSearchParams();
  if (state.subcategory) params.set("category", state.subcategory);
  if (state.query) params.set("q", state.query);
  if (state.filters.inStock) params.set("stock", "1");
  if (state.filters.minPrice) params.set("min", state.filters.minPrice);
  if (state.filters.maxPrice) params.set("max", state.filters.maxPrice);
  for (const [key, values] of Object.entries(state.filters.selected).sort(
    ([a], [b]) => a.localeCompare(b),
  )) {
    for (const value of [...new Set(values)].sort()) params.append(key, value);
  }
  if (state.sort !== "relevance") params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.view !== "grid") params.set("view", state.view);
  return params.toString();
}

export function toggleCatalogFilter(
  filters: CatalogFilters,
  key: string,
  value: string,
): CatalogFilters {
  const current = filters.selected[key] ?? [];
  const values = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  const selected = { ...filters.selected };
  if (values.length) selected[key] = values;
  else delete selected[key];
  return {
    ...filters,
    selected,
    ...(key === "price" ? { minPrice: "", maxPrice: "" } : {}),
  };
}

export function countCatalogFilters(filters: CatalogFilters) {
  return (
    Object.values(filters.selected).reduce(
      (sum, values) => sum + values.length,
      0,
    ) +
    Number(filters.inStock) +
    Number(Boolean(filters.minPrice || filters.maxPrice))
  );
}

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi");
}

export function filterCatalogProducts(
  products: CatalogProduct[],
  filters: CatalogFilters,
  query = "",
) {
  const keywords = normalize(query).split(/\s+/).filter(Boolean);
  return products.filter((product) => {
    if (filters.inStock && product.availability === "out-of-stock")
      return false;
    // A variant product matches if at least one available variant satisfies all price constraints.
    const prices = product.variants
      ?.filter((variant) => variant.stock > 0)
      .map((variant) => variant.price) ?? [product.price];
    const chosenRanges = priceRanges.filter((range) =>
      filters.selected.price?.includes(range.value),
    );
    if (
      !prices.some(
        (price) =>
          (!filters.minPrice || price >= Number(filters.minPrice)) &&
          (!filters.maxPrice || price <= Number(filters.maxPrice)) &&
          (!chosenRanges.length ||
            chosenRanges.some(
              (range) => price >= range.min && price < range.max,
            )),
      )
    )
      return false;
    for (const [key, values] of Object.entries(filters.selected)) {
      if (key === "price" || !values.length) continue;
      const actual =
        key === "brand"
          ? [product.brand]
          : key === "origin"
            ? [product.origin]
            : specificationValues(product.technicalSpecs[key]);
      if (!values.some((value) => actual.includes(value))) return false;
    }
    const text = normalize(
      [
        product.name,
        product.slug,
        product.sku,
        product.brand,
        ...Object.values(product.technicalSpecs).map(specificationText),
      ].join(" "),
    );
    return keywords.every((keyword) => text.includes(keyword));
  });
}

export function sortCatalogProducts(
  products: CatalogProduct[],
  sort: CatalogSort,
) {
  return [...products].sort((a, b) => {
    switch (sort) {
      case "newest":
        return (
          b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)
        );
      case "popular":
        return b.popularity - a.popularity || a.id.localeCompare(b.id);
      case "price_asc":
        return a.price - b.price || a.id.localeCompare(b.id);
      case "price_desc":
        return b.price - a.price || a.id.localeCompare(b.id);
      case "name_asc":
        return a.name.localeCompare(b.name, "vi", { numeric: true });
      default:
        return 0;
    }
  });
}

export function paginateCatalogProducts(
  products: CatalogProduct[],
  requestedPage: number,
  pageSize = PAGE_SIZE,
) {
  const totalPages = Math.max(1, Math.ceil(products.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  return {
    products: products.slice((page - 1) * pageSize, page * pageSize),
    page,
    totalPages,
    total: products.length,
  };
}

export function getFacetCounts(
  products: CatalogProduct[],
  filters: CatalogFilters,
  definitions: FilterDefinition[],
  query = "",
) {
  const counts: Record<string, Record<string, number>> = {};
  for (const definition of definitions) {
    const selected = { ...filters.selected };
    delete selected[definition.key];
    const remaining = filterCatalogProducts(
      products,
      {
        ...filters,
        selected,
        ...(definition.key === "price" ? { minPrice: "", maxPrice: "" } : {}),
      },
      query,
    );
    counts[definition.key] = {};
    for (const option of definition.options) {
      counts[definition.key][option.value] = filterCatalogProducts(remaining, {
        ...emptyCatalogFilters(),
        selected: { [definition.key]: [option.value] },
      }).length;
    }
  }
  return counts;
}
