import "server-only";
import { cache } from "react";
import { cachePublicCatalog } from "./cache";
import { createPublicSupabase } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { categoryDto, catalogDto, detailDto, type CatalogRow } from "./dto";
import type {
  CatalogCategory,
  CatalogState,
  FilterDefinition,
} from "@/data/catalog/types";
import { parseCatalogSearch } from "@/lib/catalog";
import { priceRanges } from "@/data/catalog/mock-filter-config";
import { discountedPrice } from "@/lib/product-discount";
export const catalogSelect =
  "id,slug,sku,name,tags,discount_percent,mpn,category_id,specs,short_spec,description,is_genuine,data_verified,catalog_content,selling_unit,package_contents,technical_warnings,created_at,sold_count,datasheet_url,brand:brands!products_brand_id_fkey(id,name),category:categories!products_category_id_fkey(id,slug,name,ui_metadata),variants:product_variants!product_variants_product_id_fkey(id,name,sku,price,compare_at_price,stock,is_default,is_active,min_order_qty,quantity_step,attributes,specs,mpn,catalog_content),images:product_images!product_images_product_id_fkey(id,url,alt_text,variant_id,image_type,sort_order)" as const;
function databaseError(error: { message: string } | null) {
  if (error)
    throw new Error("Không thể tải dữ liệu danh mục. Vui lòng thử lại.", {
      cause: error,
    });
}
export const getCategories = cache(
  cachePublicCatalog(async () => {
    const { data, error } = await createPublicSupabase()
      .from("categories")
      .select("id,slug,name,description,parent_id,ui_metadata")
      .order("sort_order")
      .order("id");
    databaseError(error);
    const categories = (data ?? []).map((row) => categoryDto(row, data ?? []));
    if (categories.some((c) => c.id === "all")) return categories;
    // The all-products UI is an aggregate, even when a real catalog has no synthetic root row.
    return [
      {
        id: "all",
        slug: "",
        name: "Tất cả linh kiện",
        eyebrow: "LINH KIỆN & ROBOTICS",
        description: "Tìm linh kiện phù hợp cho dự án của bạn.",
        icon: "box" as const,
      },
      ...categories.map((c) => ({ ...c, parentId: c.parentId ?? "all" })),
    ];
  }, "catalog-categories-v1"),
);
export function categoryAncestors(
  category: CatalogCategory,
  categories: CatalogCategory[],
): CatalogCategory[] {
  const ids = new Set<string>();
  const parents: CatalogCategory[] = [];
  let current = categories.find((c) => c.id === category.parentId);
  while (current && !ids.has(current.id)) {
    ids.add(current.id);
    parents.unshift(current);
    current = categories.find((c) => c.id === current?.parentId);
  }
  return parents;
}
export function categoryTree(categories: CatalogCategory[]) {
  const build = (
    parentId?: string,
  ): import("@/data/category-tree").CategoryNode[] =>
    categories
      .filter((c) => c.parentId === parentId)
      .map((c) => ({
        id: c.id,
        name: c.name,
        href: c.slug ? `/products/${c.slug}` : "/products",
        icon: c.icon,
        children: build(c.id),
      }));
  const all = categories.find((c) => c.id === "all");
  return build(all?.id);
}
export type CatalogResponse = {
  ids: string[];
  total: number;
  facets: Record<string, Record<string, number>>;
};
export type ServerCatalog = {
  state: CatalogState;
  definitions: FilterDefinition[];
  counts: CatalogResponse["facets"];
  total: number;
  categories: CatalogCategory[];
};
const search = async (category: string | null, state: CatalogState) => {
  const selected = { ...state.filters.selected };
  delete selected.price;
  const ranges = priceRanges
    .filter((r) => state.filters.selected.price?.includes(r.value))
    .map((r) => ({ min: r.min, max: Number.isFinite(r.max) ? r.max : null }));
  return searchPublicCatalog({
    p_category: category ?? undefined,
    p_filters: { ...state.filters, selected, ranges } as Json,
    p_query: state.query,
    p_sort: state.sort,
    p_page: Math.min(state.page, 1000),
    p_page_size: 12,
  });
};

type SearchArgs = NonNullable<
  import("@/lib/supabase/database.types").Database["public"]["Functions"]["catalog_search"]["Args"]
>;

// Keep PostgreSQL's variant-aware filters and fuzzy ranking identical.
export const searchPublicCatalog = cachePublicCatalog(
  async (args: SearchArgs) => {
    const { data, error } = await createPublicSupabase().rpc(
      "catalog_search",
      args,
    );
    databaseError(error);
    return data as unknown as CatalogResponse;
  },
  "catalog-search-v1",
);

// Homepage shelves only need the ranked first page, not filter definitions.
export async function loadHomeShelves(
  featured: CatalogCategory | undefined,
  sensors: CatalogCategory | undefined,
) {
  const idsFor = async (category: CatalogCategory | undefined) =>
    category
      ? (
          await search(
            category.slug || null,
            parseCatalogSearch(new URLSearchParams(), category, []),
          )
        ).ids
      : [];
  const [featuredIds, sensorIds] = await Promise.all([
    idsFor(featured),
    idsFor(sensors),
  ]);
  const byId = new Map(
    (await getCatalogByIds([...new Set([...featuredIds, ...sensorIds])])).map(
      (product) => [product.id, product],
    ),
  );
  const inRankOrder = (ids: string[]) =>
    ids.flatMap((id) => {
      const product = byId.get(id);
      return product ? [product] : [];
    });
  return {
    products: inRankOrder(featuredIds),
    sensorProducts: inRankOrder(sensorIds),
  };
}
const getCatalogFilterSpecs = cachePublicCatalog(async () => {
  const { data, error } = await createPublicSupabase()
    .from("spec_definitions")
    .select("key,label,is_filterable,category_id,unit");
  databaseError(error);
  return data ?? [];
}, "catalog-filter-specs-v1");
export async function loadCatalog(
  category: CatalogCategory,
  params: URLSearchParams,
) {
  const categories = await getCategories();
  const empty = parseCatalogSearch(new URLSearchParams(), category, []);
  const [initial, specs] = await Promise.all([
    search(category.slug || null, empty),
    // All-products exposes brand/origin/price only; specs cannot affect it.
    category.id === "all" ? [] : getCatalogFilterSpecs(),
  ]);
  const definitions: FilterDefinition[] = [
    {
      key: "price",
      label: "Khoảng giá",
      options: priceRanges.map((r) => ({ value: r.value, label: r.label })),
    },
    ...Object.entries(initial.facets)
      .filter(
        ([key]) =>
          ["brand", "origin"].includes(key) ||
          (category.id !== "all" &&
            specs.some((s) => s.key === key && s.is_filterable)),
      )
      .map(([key, values]) => ({
        key,
        label:
          key === "brand"
            ? "Thương hiệu"
            : key === "origin"
              ? "Nguồn gốc sản phẩm"
              : (specs.find((s) => s.key === key)?.label ?? key),
        options: Object.keys(values)
          .sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
          .map((value) => ({
            value,
            label:
              key === "origin"
                ? ({
                    original: "Chính hãng đã xác minh",
                    compatible: "Tương thích",
                    unverified: "Chưa xác minh",
                  }[value] ?? value)
                : value,
          })),
      })),
  ];
  const state = parseCatalogSearch(params, category, definitions, categories);
  const target = state.subcategory || category.slug || null;
  let result = params.toString() === "" ? initial : await search(target, state);
  const pages = Math.max(1, Math.ceil(result.total / 12));
  if (state.page > pages) {
    state.page = pages;
    result = await search(target, state);
  }
  const products = await getCatalogByIds(result.ids);
  const counts = Object.fromEntries(
    definitions.map((d) => [
      d.key,
      Object.fromEntries(
        d.options.map((o) => [o.value, result.facets[d.key]?.[o.value] ?? 0]),
      ),
    ]),
  );
  return {
    products,
    server: {
      state,
      definitions,
      counts,
      total: result.total,
      categories,
    } satisfies ServerCatalog,
  };
}
// Small pages keep rich product content below the Data Cache entry size limit.
const getPublicCatalogPage = cachePublicCatalog(async (page: number) => {
  const { data, error } = await createPublicSupabase()
    .from("products")
    .select(catalogSelect)
    .order("id")
    .range(page * 5, page * 5 + 4);
  databaseError(error);
  return data as unknown as CatalogRow[];
}, "catalog-products-v1");

export const getPublicCatalog = cache(async () => {
  const rows: CatalogRow[] = [];
  for (let page = 0; ; page++) {
    const batch = await getPublicCatalogPage(page);
    rows.push(...batch);
    if (batch.length < 5) return rows;
  }
});

export async function getCatalogByIds(ids: string[]) {
  if (!ids.length) return [];
  if (ids.length > 100) throw new Error("Catalog batch too large");
  const rows = await getPublicCatalog();
  const map = new Map(rows.map((row) => [row.id, catalogDto(row)]));
  return ids.flatMap((id) => (map.get(id) ? [map.get(id)!] : []));
}
export const getDetail = cache(
  cachePublicCatalog(async (slug: string) => {
    const client = createPublicSupabase();
    const row = (await getPublicCatalog()).find(
      (product) => product.slug === slug,
    );
    if (!row) return null;
    const [tiers, documents, definitions, reviews, relations] =
      await Promise.all([
        client
          .from("price_tiers")
          .select("variant_id,min_qty,price")
          .in(
            "variant_id",
            row.variants.map((v) => v.id),
          ),
        client
          .from("product_documents")
          .select("id,variant_id,title,description,document_type,url,version")
          .eq("product_id", row.id)
          .order("sort_order"),
        client
          .from("spec_definitions")
          .select("key,label,group_name,unit,is_highlighted,category_id"),
        client
          .from("reviews")
          .select("id,rating,comment,created_at")
          .eq("product_id", row.id)
          .order("created_at", { ascending: false })
          .limit(20),
        client
          .from("product_relationships")
          .select(
            "related_product_id,relationship_type,variant_id,related_variant_id",
          )
          .eq("product_id", row.id)
          .order("sort_order")
          .limit(24),
      ]);
    for (const r of [tiers, documents, definitions, reviews, relations])
      databaseError(r.error);
    const categories = await getCategories();
    const cat = categories.find((c) => c.id === row.category?.slug);
    const hierarchy = cat
      ? [cat, ...categoryAncestors(cat, categories).reverse()]
      : [];
    // Category DTOs already carry the database IDs. Keep nearest-category precedence.
    const order = new Map(
      hierarchy.flatMap((category, index) =>
        category.databaseId ? [[category.databaseId, index] as const] : [],
      ),
    );
    const seen = new Set<string>();
    const inherited = (definitions.data ?? [])
      .filter((d) => order.has(d.category_id))
      .sort(
        (a, b) =>
          (order.get(a.category_id) ?? 0) - (order.get(b.category_id) ?? 0),
      )
      .filter((d) => {
        if (seen.has(d.key)) return false;
        seen.add(d.key);
        return true;
      });
    const detail = detailDto(row, {
      tiers: tiers.data ?? [],
      documents: documents.data ?? [],
      definitions: inherited,
      reviews: reviews.data ?? [],
    });
    const related = await getCatalogByIds([
      ...new Set(relations.data?.map((r) => r.related_product_id) ?? []),
    ]);
    const applicable = (variantId: string | null) => [
      ...new Set(
        (relations.data ?? [])
          .filter(
            (r) =>
              (r.relationship_type === "compatible_accessory" ||
                r.relationship_type === "frequently_bought_together") &&
              (r.variant_id === null || r.variant_id === variantId),
          )
          .flatMap(
            (r) =>
              related.find((p) => p.id === r.related_product_id)?.slug ?? [],
          ),
      ),
    ];
    detail.compatibleSlugs = applicable(null);
    for (const variantId of Object.keys(detail.variantContent ?? {}))
      detail.variantContent![variantId].compatibleSlugs = applicable(variantId);
    return { product: detail, related, category: cat, categories };
  }, "catalog-detail-v1"),
);
export async function resolveVariants(ids: string[]) {
  const client = createPublicSupabase();
  if (ids.length > 100 || ids.some((id) => !/^[-a-f0-9]{36}$/i.test(id)))
    throw new Error("Invalid variant references");
  const { data, error } = await client
    .from("product_variants")
    .select("id,product_id")
    .in("id", ids);
  databaseError(error);
  const productResult = await client
    .from("products")
    .select(catalogSelect)
    .in("id", [...new Set(data?.map((v) => v.product_id) ?? [])]);
  databaseError(productResult.error);
  const products = (productResult.data as unknown as CatalogRow[]).map(
    catalogDto,
  );
  const tiers = await client
    .from("price_tiers")
    .select("variant_id,min_qty,price")
    .in("variant_id", ids);
  databaseError(tiers.error);
  return (data ?? []).flatMap((v) => {
    const p = products.find((p) => p.id === v.product_id);
    if (!p) return [];
    const variant = p.variants?.find((x) => x.id === v.id);
    if (p.variants && !variant) return [];
    return [
      {
        ...p,
        id: v.id,
        variantId: v.id,
        databaseId: v.product_id,
        name: variant ? `${p.name} — ${variant.label}` : p.name,
        sku: variant?.sku ?? p.sku,
        variantLabel: variant?.label,
        price: variant?.price ?? p.price,
        priceMax: undefined,
        originalPrice: variant ? variant.originalPrice : p.originalPrice,
        originalPriceMax: undefined,
        stock: variant?.stock ?? p.stock,
        availability:
          (variant?.stock ?? p.stock) === 0
            ? ("out-of-stock" as const)
            : ("in-stock" as const),
        minimumQuantity: variant?.minimumQuantity ?? p.minimumQuantity,
        quantityStep: variant?.quantityStep ?? p.quantityStep,
        pricingTiers: (tiers.data ?? [])
          .filter((t) => t.variant_id === v.id)
          .sort((a, b) => a.min_qty - b.min_qty)
          .map((t) => ({
            minimum: t.min_qty,
            price: discountedPrice(t.price, p.discountPercent),
            originalPrice: p.discountPercent ? t.price : undefined,
          })),
        requiresVariantSelection: false,
      },
    ];
  });
}
