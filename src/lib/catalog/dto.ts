import type { Database, Json } from "@/lib/supabase/database.types";
import type {
  CatalogCategory,
  CatalogProduct,
  CatalogVariant,
  SpecificationValue,
} from "@/data/catalog/types";
import type {
  ProductDetail,
  ProductContent,
} from "@/data/product-detail/types";
import type { Product } from "@/data/storefront";
import { discountedPrice } from "@/lib/product-discount";
type Row<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type CatalogRow = Pick<
  Row<"products">,
  | "id"
  | "slug"
  | "sku"
  | "name"
  | "tags"
  | "discount_percent"
  | "mpn"
  | "category_id"
  | "specs"
  | "short_spec"
  | "description"
  | "is_genuine"
  | "data_verified"
  | "catalog_content"
  | "selling_unit"
  | "package_contents"
  | "technical_warnings"
  | "created_at"
  | "sold_count"
  | "datasheet_url"
> & {
  brand: Pick<Row<"brands">, "id" | "name"> | null;
  category: Pick<
    Row<"categories">,
    "id" | "slug" | "name" | "ui_metadata"
  > | null;
  variants: Pick<
    Row<"product_variants">,
    | "id"
    | "name"
    | "sku"
    | "price"
    | "compare_at_price"
    | "stock"
    | "is_default"
    | "is_active"
    | "min_order_qty"
    | "quantity_step"
    | "attributes"
    | "specs"
    | "mpn"
    | "catalog_content"
  >[];
  images: Pick<
    Row<"product_images">,
    "id" | "url" | "alt_text" | "variant_id" | "image_type" | "sort_order"
  >[];
};
export function object(
  value: Json | undefined | null,
): Record<string, Json | undefined> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value ?? {})
    : {};
}
export function specifications(
  value: Json,
): Record<string, SpecificationValue> {
  return Object.fromEntries(
    Object.entries(object(value)).filter(
      ([, v]) =>
        typeof v === "string" ||
        typeof v === "number" ||
        typeof v === "boolean" ||
        (Array.isArray(v) &&
          v.every((x) => typeof x === "string" || typeof x === "number")),
    ),
  ) as Record<string, SpecificationValue>;
}
export function categoryDto(
  row: Pick<
    Row<"categories">,
    "id" | "slug" | "name" | "description" | "parent_id" | "ui_metadata"
  >,
  rows: Pick<Row<"categories">, "id" | "slug">[],
): CatalogCategory {
  const meta = object(row.ui_metadata);
  return {
    databaseId: row.id,
    id: row.slug,
    slug: row.slug === "all" ? "" : row.slug,
    name: row.name,
    parentId: rows.find((c) => c.id === row.parent_id)?.slug,
    eyebrow:
      typeof meta.eyebrow === "string" ? meta.eyebrow : "LINH KIỆN & ROBOTICS",
    description: row.description ?? "",
    icon: (typeof meta.icon === "string"
      ? meta.icon
      : "box") as CatalogCategory["icon"],
    family: meta.family as CatalogCategory["family"],
  };
}
export function catalogDto(row: CatalogRow): CatalogProduct {
  const content = object(row.catalog_content);
  const discountPercent = row.discount_percent ?? 0;
  const active = row.variants
    .filter((v) => v.is_active)
    .sort(
      (a, b) =>
        Number(b.is_default) - Number(a.is_default) || a.id.localeCompare(b.id),
    );
  const current = active[0];
  const variants: CatalogVariant[] = active.map((v) => ({
    id: v.id,
    label: v.name,
    price: discountedPrice(v.price, discountPercent),
    originalPrice: discountPercent > 0 ? v.price : (v.compare_at_price ?? undefined),
    stock: v.stock,
    sku: v.sku,
    mpn: v.mpn ?? undefined,
    minimumQuantity: v.min_order_qty,
    quantityStep: v.quantity_step,
    options: Object.fromEntries(
      Object.entries(object(v.attributes)).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
  }));
  const prices = variants.map((v) => v.price);
  const originalPrices = active.map((v) => v.price);
  const technicalSpecs = specifications(row.specs);
  return {
    id: row.id,
    databaseId: row.id,
    variantId: current?.id,
    dataVerified: row.data_verified,
    slug: row.slug,
    sku: row.sku,
    mpn: row.mpn ?? undefined,
    name: row.name,
    tags: row.tags ?? [],
    discountPercent,
    brand: row.brand?.name ?? "Chưa cập nhật",
    category: (content.category ?? "Mạch & Module") as Product["category"],
    categoryId: row.category?.slug ?? "all",
    origin:
      row.is_genuine === null
        ? "unverified"
        : row.is_genuine
          ? "original"
          : "compatible",
    comparisonGroup: (content.comparisonGroup ??
      "accessories") as CatalogProduct["comparisonGroup"],
    art: (content.art ?? "controller") as Product["art"],
    price: prices.length ? Math.min(...prices) : 0,
    priceMax: prices.length > 1 ? Math.max(...prices) : undefined,
    originalPrice: discountPercent > 0 && originalPrices.length
      ? Math.min(...originalPrices)
      : active.length === 1 ? (current?.compare_at_price ?? undefined) : undefined,
    originalPriceMax: discountPercent > 0 && originalPrices.length > 1 ? Math.max(...originalPrices) : undefined,
    stock: active.reduce((n, v) => n + v.stock, 0),
    availability: active.some((v) => v.stock > 0) ? "in-stock" : "out-of-stock",
    image:
      row.images
        .filter((i) => i.variant_id === null && i.image_type === "photo")
        .sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? "",
    sourceUrl: typeof content.sourceUrl === "string" ? content.sourceUrl : "",
    detailHref: `/products/${row.category?.slug ?? "all"}/${row.slug}`,
    specifications: row.short_spec?.split(" · ") ?? [],
    technicalSpecs,
    variants: variants.length > 1 ? variants : undefined,
    requiresVariantSelection: variants.length > 1,
    createdAt: row.created_at,
    popularity: row.sold_count,
    sellingUnit: row.selling_unit,
    minimumQuantity: current?.min_order_qty ?? 1,
    quantityStep: current?.quantity_step ?? 1,
  };
}
export type DetailExtras = {
  tiers: Pick<Row<"price_tiers">, "variant_id" | "min_qty" | "price">[];
  documents: Pick<
    Row<"product_documents">,
    | "id"
    | "variant_id"
    | "title"
    | "description"
    | "document_type"
    | "url"
    | "version"
  >[];
  definitions: Pick<
    Row<"spec_definitions">,
    "key" | "label" | "group_name" | "unit" | "is_highlighted"
  >[];
  reviews: Pick<Row<"reviews">, "id" | "rating" | "comment" | "created_at">[];
};
export function detailDto(row: CatalogRow, extra: DetailExtras): ProductDetail {
  const card = catalogDto(row);
  const baseSpecs = specifications(row.specs);
  function groups(specs: Record<string, SpecificationValue>) {
    const grouped = new Map<string, { label: string; value: string }[]>();
    for (const [key, value] of Object.entries(specs)) {
      const d = extra.definitions.find((d) => d.key === key);
      const group = d?.group_name ?? "Thông tin kỹ thuật";
      const values = grouped.get(group) ?? [];
      values.push({
        label: d?.label ?? key,
        value: `${Array.isArray(value) ? value.join(" · ") : String(value)}${d?.unit ? ` ${d.unit}` : ""}`,
      });
      grouped.set(group, values);
    }
    return [...grouped].map(([title, rows]) => ({ title, rows }));
  }
  const imageDto = (variantId: string | null) =>
    row.images
      .filter((i) => i.variant_id === variantId)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({
        src: i.url,
        alt: i.alt_text ?? row.name,
        caption: i.alt_text ?? row.name,
        diagram: i.image_type !== "photo",
      }));
  const docs = (variantId: string | null) =>
    extra.documents
      .filter((d) => d.variant_id === null || d.variant_id === variantId)
      .map((d) => ({
        title: d.title,
        description: d.description ?? "",
        format: d.document_type,
        href: d.url,
        revision: d.version ?? undefined,
        source: "Tài liệu danh mục",
      }));
  const tiers = (id: string) =>
    extra.tiers
      .filter((t) => t.variant_id === id)
      .sort((a, b) => a.min_qty - b.min_qty)
      .map((t) => ({ minimum: t.min_qty, price: discountedPrice(t.price, row.discount_percent ?? 0), originalPrice: row.discount_percent > 0 ? t.price : undefined }));
  const active = row.variants.filter((v) => v.is_active);
  const combinedImages = (variantId: string) => {
    const own = imageDto(variantId);
    const all = own.length
      ? [...own, ...imageDto(null).filter((i) => !i.diagram)]
      : imageDto(null);
    return all.filter(
      (image, index) => all.findIndex((x) => x.src === image.src) === index,
    );
  };
  const variantContent: Record<
    string,
    Partial<ProductContent>
  > = Object.fromEntries(
    active.map((v) => {
      const merged = { ...baseSpecs, ...specifications(v.specs) };
      return [
        v.id,
        {
          sku: v.sku,
          mpn: v.mpn ?? undefined,
          minimumQuantity: v.min_order_qty,
          quantityStep: v.quantity_step,
          pricingTiers: tiers(v.id),
          specificationGroups: groups(merged),
          keySpecifications: groups(merged)
            .flatMap((g) => g.rows)
            .slice(0, 6),
          images: combinedImages(v.id),
          diagrams: combinedImages(v.id).filter((i) => i.diagram),
          ...(Array.isArray(
            object(object(v.catalog_content).content).packageContents,
          )
            ? {
                packageContents: (
                  object(object(v.catalog_content).content)
                    .packageContents as Json[]
                ).filter((v): v is string => typeof v === "string"),
              }
            : {}),
          documents: docs(v.id),
        },
      ];
    }),
  );
  const content = object(row.catalog_content);
  const rich = content as unknown as Partial<ProductDetail>;
  const richFields = {
    descriptionBlocks: rich.descriptionBlocks,
    features: rich.features,
    applications: rich.applications,
    tutorials: rich.tutorials,
    questions: rich.questions,
    chipManufacturer: rich.chipManufacturer,
    boardManufacturer: rich.boardManufacturer,
  };
  return {
    ...richFields,
    ...card,
    sku: row.sku,
    demo: !row.data_verified,
    description: row.description?.split(/\n\n+/) ?? [],
    descriptionHtml: typeof content.descriptionHtml === "string" ? content.descriptionHtml : undefined,
    images: imageDto(null),
    diagrams: imageDto(null).filter((i) => i.diagram),
    keySpecifications: groups(baseSpecs)
      .flatMap((g) => g.rows)
      .slice(0, 6),
    specificationGroups: groups(baseSpecs),
    packageContents: Array.isArray(row.package_contents)
      ? row.package_contents.filter((v): v is string => typeof v === "string")
      : [],
    warnings: Array.isArray(row.technical_warnings)
      ? row.technical_warnings.filter((v): v is string => typeof v === "string")
      : [],
    documents: docs(null),
    variantContent,
    variants: card.variants?.map((v) => ({ ...v, pricingTiers: tiers(v.id) })),
    pricingTiers: card.variantId ? tiers(card.variantId) : [],
    explicitSelection: rich.explicitSelection,
    variantDimensions: card.variants?.length
      ? (rich.variantDimensions ?? [
          {
            key: "version",
            label: "Phiên bản",
            options: card.variants.map((v) => v.label),
          },
        ])
      : undefined,
    // The default single variant uses the same database identity for cart/checkout.
    reviews: extra.reviews.map((r) => ({
      id: r.id,
      author: "Khách hàng",
      rating: r.rating,
      date: r.created_at,
      body: r.comment ?? "",
    })),
    ...(typeof content.excludedItems === "object" &&
    Array.isArray(content.excludedItems)
      ? {
          excludedItems: content.excludedItems.filter(
            (x): x is string => typeof x === "string",
          ),
        }
      : {}),
  };
}
