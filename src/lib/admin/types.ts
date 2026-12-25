/* eslint-disable @typescript-eslint/no-explicit-any */
export type AdminStatus = "active" | "draft" | "hidden";

export type AdminVariant = {
  id?: string;
  name: string;
  sku: string;
  mpn: string;
  price: number;
  compare_at_price: number | null;
  stock: number;
  expected_stock?: number;
  is_default: boolean;
  is_active: boolean;
  min_order_qty: number;
  quantity_step: number;
  low_stock_threshold: number;
  attributes: Record<string, string>;
  specs: Record<string, unknown>;
  tiers: Array<{ id?: string; min_qty: number; price: number }>;
};

export type AdminProduct = {
  id: string;
  discount_percent: number;
  name: string;
  tags: string[];
  sku: string;
  mpn: string | null;
  slug: string;
  category_id: string | null;
  category_name: string | null;
  brand_id: string | null;
  brand_name: string | null;
  short_spec: string | null;
  selling_unit: string;
  description: string | null;
  description_html?: string;
  specs: Record<string, unknown>;
  package_contents: unknown[];
  technical_warnings: unknown[];
  datasheet_url: string | null;
  warranty_months: number;
  is_genuine: boolean | null;
  data_verified: boolean;
  genuineness_evidence: string | null;
  is_featured: boolean;
  is_new: boolean;
  is_bestseller: boolean;
  status: AdminStatus;
  price_from: number | null;
  price_to: number | null;
  in_stock: boolean;
  updated_at: string;
  created_at: string;
  images: Array<{ id: string; url: string; alt_text: string | null; sort_order: number }>;
  documents: Array<{ id: string; title: string; document_type: string; url: string; description: string | null; version: string | null }>;
  variants: AdminVariant[];
};

export type AdminReferenceData = {
  categories: Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean }>;
  brands: Array<{ id: string; name: string; slug: string; website_url: string | null }>;
  specs: Array<{
    id: string;
    category_id: string | null;
    key: string;
    label: string;
    data_type: string;
    unit: string | null;
    group_name: string | null;
    sort_order: number;
    is_filterable: boolean;
    is_highlighted: boolean;
    is_required: boolean;
    allowed_values: unknown[];
  }>;
};

export const defaultVariant = (): AdminVariant => ({
  name: "Cấu hình mặc định",
  sku: "",
  mpn: "",
  price: 0,
  compare_at_price: null,
  stock: 0,
  is_default: true,
  is_active: true,
  min_order_qty: 1,
  quantity_step: 1,
  low_stock_threshold: 5,
  attributes: {},
  specs: {},
  tiers: [],
});

export function normalizeDefaultVariant(variants: AdminVariant[]): AdminVariant[] {
  const existingDefault = variants.findIndex((variant) => variant.is_active && variant.is_default);
  const defaultIndex = existingDefault >= 0 ? existingDefault : variants.findIndex((variant) => variant.is_active);
  return variants
    .map((variant, index) => ({ ...variant, is_default: index === defaultIndex }))
    .sort((left, right) => Number(right.is_default) - Number(left.is_default));
}

export function syncPrimaryVariantSku(
  variants: AdminVariant[],
  previousProductSku: string,
  nextProductSku: string,
): AdminVariant[] {
  const primary = variants[0];
  if (!primary || (primary.sku.trim() && primary.sku !== previousProductSku)) return variants;
  return variants.map((variant, index) => index === 0 ? { ...variant, sku: nextProductSku } : variant);
}

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function money(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

export function productFromRow(row: any): AdminProduct {
  const variants = Array.isArray(row.product_variants) ? row.product_variants : [];
  return {
    id: row.id,
    discount_percent: Number(row.discount_percent ?? 0),
    name: row.name,
    tags: Array.isArray(row.tags) ? row.tags : [],
    sku: row.sku,
    mpn: row.mpn ?? null,
    slug: row.slug,
    category_id: row.category_id ?? null,
    category_name: row.categories?.name ?? null,
    brand_id: row.brand_id ?? null,
    brand_name: row.brands?.name ?? null,
    short_spec: row.short_spec ?? null,
    selling_unit: row.selling_unit ?? "cái",
    description: row.description ?? null,
    description_html: typeof row.catalog_content?.descriptionHtml === "string"
      ? row.catalog_content.descriptionHtml
      : undefined,
    specs: row.specs && typeof row.specs === "object" ? row.specs : {},
    package_contents: Array.isArray(row.package_contents) ? row.package_contents : [],
    technical_warnings: Array.isArray(row.technical_warnings) ? row.technical_warnings : [],
    datasheet_url: row.datasheet_url ?? null,
    warranty_months: row.warranty_months ?? 0,
    is_genuine: row.is_genuine ?? null,
    data_verified: Boolean(row.data_verified),
    genuineness_evidence: row.genuineness_evidence ?? null,
    is_featured: Boolean(row.is_featured),
    is_new: Boolean(row.is_new),
    is_bestseller: Boolean(row.is_bestseller),
    status: row.status,
    price_from: row.price_from ?? null,
    price_to: row.price_to ?? null,
    in_stock: Boolean(row.in_stock),
    updated_at: row.updated_at,
    created_at: row.created_at,
    images: Array.isArray(row.product_images) ? [...row.product_images].sort((left, right) => left.sort_order - right.sort_order) : [],
    documents: Array.isArray(row.product_documents) ? row.product_documents : [],
    variants: variants.map((variant: any) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku,
      mpn: variant.mpn ?? "",
      price: Number(variant.price ?? 0),
      compare_at_price: variant.compare_at_price == null ? null : Number(variant.compare_at_price),
      stock: Number(variant.stock ?? 0),
      is_default: Boolean(variant.is_default),
      is_active: variant.is_active !== false,
      min_order_qty: Number(variant.min_order_qty ?? 1),
      quantity_step: Number(variant.quantity_step ?? 1),
      low_stock_threshold: Number(variant.low_stock_threshold ?? 5),
      attributes: variant.attributes && typeof variant.attributes === "object" ? variant.attributes : {},
      specs: variant.specs && typeof variant.specs === "object" ? variant.specs : {},
      tiers: Array.isArray(variant.price_tiers)
        ? variant.price_tiers.map((tier: any) => ({ id: tier.id, min_qty: Number(tier.min_qty), price: Number(tier.price) }))
        : [],
    })),
  };
}
