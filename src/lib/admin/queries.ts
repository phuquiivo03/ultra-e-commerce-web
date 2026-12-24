/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/authorization";
import { sanitizeArticleHtml } from "@/lib/articles/content";
import { productFromRow, type AdminReferenceData } from "./types";

export const ADMIN_PAGE_SIZE = 20;
const productSelect = `id,name,tags,discount_percent,sku,mpn,slug,category_id,brand_id,short_spec,description,specs,package_contents,technical_warnings,datasheet_url,warranty_months,is_genuine,data_verified,genuineness_evidence,is_featured,is_new,is_bestseller,status,price_from,price_to,in_stock,updated_at,created_at,brands(name),categories(name),product_images(id,url,alt_text,sort_order),product_documents(id,title,document_type,url,description,version),product_variants(id,name,sku,mpn,price,compare_at_price,stock,is_default,is_active,min_order_qty,quantity_step,low_stock_threshold,attributes,specs,price_tiers(id,min_qty,price))`;

export type ProductFilters = {
  q?: string;
  status?: string;
  category?: string;
  brand?: string;
  inventory?: string;
  quality?: string;
  sort?: string;
  page?: string;
  pageSize?: string;
};

async function adminContext() {
  const context = await requirePermission("products.read");
  return { client: createPrivilegedSupabase(), userId: context.user.id };
}

async function idsForSearch(client: any, query: string) {
  if (!query) return null;
  const value = query.slice(0, 80).replace(/[%(),]/g, " ").trim();
  if (!value) return null;
  const [products, variants, brands] = await Promise.all([
    client.from("products").select("id").or(`name.ilike.%${value}%,sku.ilike.%${value}%,mpn.ilike.%${value}%`).limit(5000),
    client.from("product_variants").select("product_id").or(`sku.ilike.%${value}%,mpn.ilike.%${value}%`).limit(5000),
    client.from("brands").select("id").ilike("name", `%${value}%`).limit(500),
  ]);
  if (products.error || variants.error || brands.error) throw new Error("Không thể tìm kiếm sản phẩm.");
  const brandIds = (brands.data ?? []).map((row: any) => row.id);
  let brandProductIds: string[] = [];
  if (brandIds.length) {
    const result = await client.from("products").select("id").in("brand_id", brandIds).limit(5000);
    if (result.error) throw new Error("Không thể tìm kiếm theo thương hiệu.");
    brandProductIds = (result.data ?? []).map((row: any) => row.id);
  }
  return [...new Set([
    ...(products.data ?? []).map((row: any) => row.id),
    ...(variants.data ?? []).map((row: any) => row.product_id),
    ...brandProductIds,
  ])];
}

async function categoryIds(client: any, id: string | undefined) {
  if (!id) return null;
  const result = await client.rpc("category_descendant_ids", { root_id: id });
  if (!result.error && Array.isArray(result.data)) return result.data as string[];
  return [id];
}

async function inventoryProductIds(client: any, inventory: string | undefined) {
  if (!inventory) return null;
  const result = await client.from("product_variants").select("product_id,stock,min_order_qty,is_active,low_stock_threshold").eq("is_active", true).limit(10000);
  if (result.error) throw new Error("Không thể tải tồn kho.");
  const grouped = new Map<string, Array<{ stock: number; min: number; threshold: number }>>();
  for (const row of result.data ?? []) {
    const values = grouped.get(row.product_id) ?? [];
    values.push({ stock: Number(row.stock), min: Number(row.min_order_qty), threshold: Number(row.low_stock_threshold ?? 5) });
    grouped.set(row.product_id, values);
  }
  return [...grouped].filter(([, variants]) => {
    const sellable = variants.filter((variant) => variant.stock >= variant.min);
    if (inventory === "out") return sellable.length === 0 || sellable.every((variant) => variant.stock < variant.min);
    if (inventory === "low") return sellable.some((variant) => variant.stock <= variant.threshold);
    return sellable.some((variant) => variant.stock >= variant.min);
  }).map(([id]) => id);
}

async function qualityProductIds(client: any, quality: string | undefined) {
  if (!quality) return null;
  const result = await client.from("products").select("id,name,description,category_id,specs,datasheet_url,product_images(id),product_variants(id,is_active,sku)").limit(10000);
  if (result.error) throw new Error("Không thể kiểm tra chất lượng dữ liệu.");
  return (result.data ?? []).filter((row: any) => {
    if (quality === "no-image") return !(row.product_images?.length);
    if (quality === "no-description") return !String(row.description ?? "").trim();
    if (quality === "no-specs") return !row.specs || !Object.keys(row.specs).length;
    if (quality === "no-variant") return !(row.product_variants ?? []).some((v: any) => v.is_active && String(v.sku ?? "").trim());
    if (quality === "no-category") return !row.category_id;
    if (quality === "no-document") return !row.datasheet_url;
    return true;
  }).map((row: any) => row.id);
}

export async function getAdminProducts(filters: ProductFilters = {}) {
  const { client } = await adminContext();
  const pageSize = [20, 50, 100].includes(Number(filters.pageSize)) ? Number(filters.pageSize) : ADMIN_PAGE_SIZE;
  const page = Math.max(1, Math.min(1000, Number(filters.page) || 1));
  const [searchIds, categories, inventoryIds, qualityIds] = await Promise.all([
    idsForSearch(client, filters.q?.trim() ?? ""),
    categoryIds(client, filters.category),
    inventoryProductIds(client, filters.inventory),
    qualityProductIds(client, filters.quality),
  ]);
  const idSets = [searchIds, inventoryIds, qualityIds].filter((ids): ids is string[] => Array.isArray(ids));
  if (idSets.some((ids) => ids.length === 0)) return { products: [], total: 0, page, pageSize, stats: await getAdminStats(client) };
  let query = client.from("products").select(productSelect, { count: "exact" });
  if (filters.status && ["active", "draft", "hidden"].includes(filters.status)) query = query.eq("status", filters.status);
  if (categories) query = query.in("category_id", categories);
  if (filters.brand) query = query.eq("brand_id", filters.brand);
  if (idSets.length) {
    const ids = idSets.reduce((current, set) => current.filter((id) => set.includes(id)), idSets[0]);
    if (!ids.length) return { products: [], total: 0, page, pageSize, stats: await getAdminStats(client) };
    query = query.in("id", ids);
  }
  const sort = filters.sort ?? "updated";
  if (sort === "name") query = query.order("name", { ascending: true });
  else if (sort === "created") query = query.order("created_at", { ascending: false });
  else if (sort === "price_asc") query = query.order("price_from", { ascending: true, nullsFirst: false });
  else if (sort === "price_desc") query = query.order("price_from", { ascending: false, nullsFirst: false });
  else query = query.order("updated_at", { ascending: false });
  const from = (page - 1) * pageSize;
  const result = await query.range(from, from + pageSize - 1);
  if (result.error) {
    console.error("Admin product list query failed", {
      code: result.error.code,
      message: result.error.message,
      details: result.error.details,
      hint: result.error.hint,
    });
    throw new Error("Không thể tải danh sách sản phẩm.");
  }
  const products = (result.data ?? []).map(productFromRow);
  return { products, total: result.count ?? 0, page, pageSize, stats: await getAdminStats(client) };
}

export async function getAdminStats(client = createPrivilegedSupabase()) {
  const [all, active, draft, variants] = await Promise.all([
    client.from("products").select("id", { count: "exact", head: true }),
    client.from("products").select("id", { count: "exact", head: true }).eq("status", "active"),
    client.from("products").select("id", { count: "exact", head: true }).eq("status", "draft"),
    client.from("product_variants").select("product_id,stock,min_order_qty,low_stock_threshold,is_active").eq("is_active", true).limit(20000),
  ]);
  if (all.error || active.error || draft.error || variants.error) throw new Error("Không thể tải thống kê sản phẩm.");
  const low = new Set<string>();
  for (const variant of variants.data ?? []) {
    if (Number(variant.stock) >= Number(variant.min_order_qty) && Number(variant.stock) <= Number(variant.low_stock_threshold ?? 5)) low.add(variant.product_id);
  }
  return { total: all.count ?? 0, active: active.count ?? 0, draft: draft.count ?? 0, lowStock: low.size };
}

export async function getAdminProduct(id: string) {
  const { client } = await adminContext();
  const result = await client.from("products").select(`${productSelect},catalog_content`).eq("id", id).maybeSingle();
  if (result.error) throw new Error("Không thể tải sản phẩm.");
  if (!result.data) return null;
  const product = productFromRow(result.data);
  if (product.description_html) product.description_html = sanitizeArticleHtml(product.description_html);
  return product;
}

export async function getAdminReferences(): Promise<AdminReferenceData> {
  await requirePermission("products.read");
  const client = createPrivilegedSupabase();
  const [categories, brands, specs] = await Promise.all([
    client.from("categories").select("id,name,slug,parent_id,is_active").order("sort_order").order("name"),
    client.from("brands").select("id,name,slug,website_url").order("name"),
    client.from("spec_definitions").select("id,category_id,key,label,data_type,unit,group_name,sort_order,is_filterable,is_highlighted,is_required,allowed_values").order("sort_order").order("label"),
  ]);
  if (categories.error || brands.error || specs.error) throw new Error("Không thể tải dữ liệu tham chiếu.");
  return {
    categories: categories.data ?? [],
    brands: brands.data ?? [],
    specs: (specs.data ?? []).map((row: any) => ({ ...row, allowed_values: Array.isArray(row.allowed_values) ? row.allowed_values : [] })),
  };
}
