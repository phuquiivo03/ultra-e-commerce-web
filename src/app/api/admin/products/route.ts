/* eslint-disable @typescript-eslint/no-explicit-any */
import { invalidatePublicCatalog } from "@/lib/catalog/cache";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/authorization";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import { checkOrigin, privateHeaders, publicError, readJson, RequestError } from "@/lib/server/security";
import { slugify } from "@/lib/admin/types";
import { getAdminProducts, getAdminReferences } from "@/lib/admin/queries";
import { articleContentMaxBytes } from "@/lib/admin/articles";
import { hasArticleContent, sanitizeArticleHtml } from "@/lib/articles/content";
import { object } from "@/lib/catalog/dto";
import { parseProductTags } from "@/lib/product-tags";
import { parseDiscountPercent } from "@/lib/product-discount";
import { isStockQuantity, maxInventoryChanges } from "@/lib/admin/inventory";

function uuid(value: unknown) {
  return typeof value === "string" && /^[-a-f0-9]{36}$/i.test(value) ? value : null;
}

function cleanText(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanProduct(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new RequestError("Thông tin sản phẩm không hợp lệ.");
  const name = cleanText(value.name, 240);
  const slug = cleanText(value.slug, 140) || slugify(name);
  if (!name || !slug) throw new RequestError("Tên và đường dẫn là bắt buộc.");
  const specs = value.specs && typeof value.specs === "object" && !Array.isArray(value.specs) ? value.specs : {};
  let tags: string[];
  try {
    tags = parseProductTags(value.tags);
  } catch (error) {
    throw new RequestError(error instanceof Error ? error.message : "Tag sản phẩm không hợp lệ.", 400);
  }
  let discountPercent: number | undefined;
  try {
    if (value.discount_percent !== undefined) discountPercent = parseDiscountPercent(value.discount_percent);
  } catch (error) {
    throw new RequestError(error instanceof Error ? error.message : "Mức giảm giá không hợp lệ.", 400);
  }
  return {
    name, slug, tags,
    ...(discountPercent !== undefined ? { discount_percent: discountPercent } : {}),
    mpn: cleanText(value.mpn, 160),
    category_id: uuid(value.category_id) ?? "",
    brand_id: uuid(value.brand_id) ?? "",
    selling_unit: ["cái", "bộ", "gói", "mét", "cuộn", "hộp", "chiếc"].includes(cleanText(value.selling_unit, 20)) ? cleanText(value.selling_unit, 20) : "cái",
    short_spec: cleanText(value.short_spec, 500),
    description: cleanText(value.description, 30000),
    specs,
    package_contents: Array.isArray(value.package_contents) ? value.package_contents.slice(0, 50) : [],
    technical_warnings: Array.isArray(value.technical_warnings) ? value.technical_warnings.slice(0, 50) : [],
    datasheet_url: cleanText(value.datasheet_url, 1000),
    warranty_months: Math.max(0, Math.min(1200, Number(value.warranty_months) || 0)),
    is_genuine: typeof value.is_genuine === "boolean" ? value.is_genuine : null,
    data_verified: Boolean(value.data_verified),
    genuineness_evidence: cleanText(value.genuineness_evidence, 2000),
    is_featured: Boolean(value.is_featured), is_new: Boolean(value.is_new), is_bestseller: Boolean(value.is_bestseller),
    catalog_content: object(value.catalog_content),
    status: ["active", "draft", "hidden"].includes(value.status) ? value.status : "draft",
  };
}

function cleanVariants(value: unknown) {
  if (!Array.isArray(value) || value.length > 100) throw new RequestError("Danh sách biến thể không hợp lệ.");
  return value.map((raw: any, index) => {
    if (!raw || typeof raw !== "object") throw new RequestError(`Biến thể ${index + 1} không hợp lệ.`);
    const price = Math.round(Number(raw.price));
    const compare = raw.compare_at_price === null || raw.compare_at_price === "" ? null : Math.round(Number(raw.compare_at_price));
    const stock = Math.floor(Number(raw.stock));
    if (!Number.isFinite(price) || price < 0 || (compare !== null && (!Number.isFinite(compare) || compare < price)) || !Number.isFinite(stock) || stock < 0)
      throw new RequestError(`Giá hoặc tồn kho của biến thể ${index + 1} không hợp lệ.`);
    const tiers = Array.isArray(raw.tiers) ? raw.tiers.slice(0, 30).map((tier: any) => ({ min_qty: Math.max(2, Math.floor(Number(tier.min_qty))), price: Math.max(0, Math.round(Number(tier.price))) })) : [];
    const ids = tiers.map((tier: any) => tier.min_qty);
    if (new Set(ids).size !== ids.length) throw new RequestError(`Biến thể ${index + 1} có bậc giá trùng nhau.`);
    return {
      id: uuid(raw.id) ?? undefined,
      name: cleanText(raw.name, 200) || "Cấu hình mặc định", mpn: cleanText(raw.mpn, 160), price,
      compare_at_price: compare, stock, is_default: Boolean(raw.is_default), is_active: raw.is_active !== false,
      min_order_qty: Math.max(1, Math.floor(Number(raw.min_order_qty) || 1)), quantity_step: Math.max(1, Math.floor(Number(raw.quantity_step) || 1)),
      expected_stock: raw.expected_stock === undefined ? undefined : Math.max(0, Math.floor(Number(raw.expected_stock) || 0)),
      low_stock_threshold: Math.max(0, Math.floor(Number(raw.low_stock_threshold) || 5)),
      attributes: raw.attributes && typeof raw.attributes === "object" ? raw.attributes : {}, specs: raw.specs && typeof raw.specs === "object" ? raw.specs : {},
      catalog_content: raw.catalog_content && typeof raw.catalog_content === "object" ? raw.catalog_content : {}, tiers,
    };
  });
}

async function audit(client: any, actorId: string, action: string, entityType: string, entityId: string, before: unknown, after: unknown) {
  await client.from("admin_audit_logs").insert({ actor_id: actorId, action, entity_type: entityType, entity_id: entityId, before_data: before, after_data: after });
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const body = await readJson(request, 750_000);
    const action = typeof body.action === "string" ? body.action : "save";

    if (action === "list" || action === "list-inventory") {
      await requirePermission(action === "list-inventory" ? "inventory.manage" : "products.read");
      const filters = body.filters && typeof body.filters === "object" && !Array.isArray(body.filters)
        ? body.filters
        : {};
      if (action === "list-inventory") {
        const { products, total, pageSize } = await getAdminProducts(filters, true);
        return NextResponse.json({
          products: products.map(({ id, name, images, variants }) => ({
            id, name, image: images[0]?.url ?? null,
            variants: variants.map(({ id, name, mpn, stock, is_active }) => ({ id, name, mpn, stock, is_active })),
          })),
          total, pageSize,
        }, { headers: privateHeaders });
      }
      const [result, references] = await Promise.all([
        getAdminProducts(filters),
        getAdminReferences(),
      ]);
      return NextResponse.json({
        ...result,
        categories: references.categories.map(({ id, name }) => ({ id, name })),
        brands: references.brands.map(({ id, name }) => ({ id, name })),
      }, { headers: privateHeaders });
    }

    if (action === "update-inventory") {
      const { client } = await requirePermission("inventory.manage");
      if (!Array.isArray(body.changes) || !body.changes.length || body.changes.length > maxInventoryChanges)
        throw new RequestError("Danh sách điều chỉnh tồn kho không hợp lệ.");
      const ids = new Set<string>();
      const changes = body.changes.map((change: unknown) => {
        if (!change || typeof change !== "object") throw new RequestError("Điều chỉnh tồn kho không hợp lệ.");
        const { id, expected_stock, stock } = change as Record<string, unknown>;
        if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
          || !isStockQuantity(expected_stock) || !isStockQuantity(stock) || stock === expected_stock)
          throw new RequestError("Điều chỉnh tồn kho không hợp lệ.");
        const normalizedId = id.toLowerCase();
        if (ids.has(normalizedId)) throw new RequestError("Danh sách điều chỉnh chứa biến thể trùng lặp.");
        ids.add(normalizedId);
        return { id: normalizedId, expected_stock, stock };
      });
      const result = await client.rpc("admin_update_inventory", { p_changes: changes });
      if (result.error) {
        if (result.error.code === "40001") throw new RequestError("Tồn kho vừa thay đổi. Hãy tải lại số lượng trước khi điều chỉnh.", 409);
        if (result.error.code === "42501") throw new RequestError("Bạn không có quyền điều chỉnh tồn kho.", 403);
        throw new RequestError("Không thể lưu tồn kho.", 500);
      }
      invalidatePublicCatalog();
      revalidatePath("/admin/products");
      revalidatePath("/");
      revalidatePath("/products", "layout");
      return NextResponse.json({ updated: result.data }, { headers: privateHeaders });
    }

    if (action === "save") {
      const id = uuid(body.id);
      const context = await requirePermission(id ? "products.update" : "products.create");
      const product = cleanProduct(body.product);
      if (product.data_verified) await requirePermission("products.publish");
      const variants = cleanVariants(body.variants ?? []);
      const privileged = createPrivilegedSupabase();
      const old = id ? await privileged.from("products").select("updated_at,discount_percent,catalog_content").eq("id", id).maybeSingle() : null;
      if (old?.error) throw new RequestError("Không thể kiểm tra phiên bản sản phẩm.", 409);
      delete product.catalog_content.descriptionHtml;
      product.catalog_content = { ...object(old?.data?.catalog_content), ...product.catalog_content };
      if (body.product && typeof body.product === "object" && "description_html" in body.product) {
        const source = body.product.description_html;
        if (typeof source !== "string" || Buffer.byteLength(source) > articleContentMaxBytes) {
          throw new RequestError("Nội dung mô tả không hợp lệ hoặc vượt giới hạn dung lượng.");
        }
        const html = sanitizeArticleHtml(source);
        if (hasArticleContent(html)) product.catalog_content.descriptionHtml = html;
        else delete product.catalog_content.descriptionHtml;
      }
      const expected = typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : old?.data?.updated_at ?? null;
      if (product.discount_percent !== undefined && product.discount_percent !== (old?.data?.discount_percent ?? 0)) {
        await requirePermission("products.pricing.manage");
      }
      // Content and price/inventory permissions are evaluated before handing the
      // aggregate to SQL. The SQL function repeats identity and write checks.
      if (id && variants.length) {
        const existing = await privileged.from("product_variants").select("id,price,stock").eq("product_id", id);
        if (existing.error) throw new RequestError("Không thể kiểm tra biến thể.", 409);
        const existingById = new Map((existing.data ?? []).map((row: any) => [row.id, row]));
        const changesPrice = variants.some((variant) => { const row = variant.id ? existingById.get(variant.id) : null; return !row || Number(row.price) !== variant.price; });
        const changesStock = variants.some((variant) => { const row = variant.id ? existingById.get(variant.id) : null; return !row || Number(row.stock) !== variant.stock; });
        if (changesPrice) await requirePermission("products.pricing.manage");
        if (changesStock) await requirePermission("inventory.manage");
      }
      const result = await (context.client as any).rpc("admin_save_product", { p_product_id: id, p_expected_updated_at: expected, p_product: product, p_variants: variants });
      if (result.error) {
        if (result.error.code === "40001") throw new RequestError(result.error.message?.includes("INVENTORY_CONFLICT") ? "Tồn kho vừa thay đổi bởi một thao tác khác. Hãy tải lại trước khi lưu." : "Sản phẩm đã được cập nhật bởi người khác. Hãy tải lại bản mới trước khi lưu.", 409);
        if (result.error.code === "23505") throw new RequestError("Đường dẫn đã tồn tại.", 409);
        if (result.error.code === "42501") throw new RequestError("Bạn không có quyền thực hiện thao tác này.", 403);
        const message = result.error.message ?? "";
        if (message.includes("PUBLISH_ACTIVE_CATEGORY_REQUIRED"))
          throw new RequestError("Sản phẩm đang bán cần thuộc danh mục đang hiển thị.");
        if (result.error.code === "23503" && message.includes("products_category_id_fkey"))
          throw new RequestError("Danh mục đã chọn không còn tồn tại. Hãy tải lại trang và chọn danh mục khác.");
        const specError = /^(REQUIRED_SPEC_MISSING|UNKNOWN_SPEC_KEY|SPEC_TYPE_MISMATCH|SPEC_ARRAY_REQUIRED|SPEC_ARRAY_ELEMENT_TYPE): (.+)$/.exec(message);
        if (specError) {
          const [, reason, key] = specError;
          throw new RequestError(reason === "REQUIRED_SPEC_MISSING"
            ? `Hãy nhập thông số bắt buộc của danh mục: ${key}.`
            : `Thông số ${key} không phù hợp với danh mục đã chọn.`);
        }
        throw new RequestError(result.error.message?.includes("PRODUCT_IDENTITY") ? "Tên và đường dẫn là bắt buộc." : "Không thể lưu sản phẩm.", 400);
      }
      const savedProduct = await privileged.from("products").select("updated_at").eq("id", result.data).maybeSingle();
      invalidatePublicCatalog();
      revalidatePath("/admin/products"); revalidatePath(`/admin/products/${result.data}/edit`);
      revalidatePath("/");
      revalidatePath("/products", "layout");
      return NextResponse.json({ id: result.data, updatedAt: savedProduct.data?.updated_at ?? null }, { headers: privateHeaders });
    }

    if (action === "hide") {
      const id = uuid(body.id); if (!id) throw new RequestError("Sản phẩm không hợp lệ.");
      const { user } = await requirePermission("products.hide"); const client = createPrivilegedSupabase();
      const before = await client.from("products").select("status").eq("id", id).maybeSingle();
      const result = await client.from("products").update({ status: "hidden" }).eq("id", id).select("updated_at").maybeSingle();
      if (result.error) throw new RequestError("Không thể ẩn sản phẩm.", 409);
      await audit(client, user.id, "product.hidden", "product", id, before.data, { status: "hidden" });
      invalidatePublicCatalog();
      revalidatePath("/admin/products"); revalidatePath("/products", "layout");
      return NextResponse.json({ ok: true, updatedAt: result.data?.updated_at ?? null }, { headers: privateHeaders });
    }

    if (action === "duplicate") {
      const id = uuid(body.id); if (!id) throw new RequestError("Sản phẩm không hợp lệ.");
      const context = await requirePermission("products.duplicate");
      await requirePermission("products.create");
      const source = await createPrivilegedSupabase().from("products").select("*").eq("id", id).maybeSingle();
      if (source.error || !source.data) throw new RequestError("Không tìm thấy sản phẩm.", 404);
      const privileged = createPrivilegedSupabase();
      const [variants, documents] = await Promise.all([
        privileged.from("product_variants").select("id,name,mpn,price,compare_at_price,is_default,is_active,min_order_qty,quantity_step,low_stock_threshold,attributes,specs,catalog_content").eq("product_id", id),
        privileged.from("product_documents").select("title,description,document_type,url,file_size,version,sort_order").eq("product_id", id),
      ]);
      if (variants.error) throw new RequestError("Không thể đọc biến thể sản phẩm.", 409);
      const suffix = `COPY-${Date.now().toString(36).toUpperCase()}`;
      const product = cleanProduct({ ...source.data, id: undefined, name: `${source.data.name} (bản sao)`, slug: `${source.data.slug}-${suffix.toLowerCase()}`.slice(0, 140), status: "draft", is_featured: false, is_new: false, is_bestseller: false });
      const draftVariants = (variants.data ?? []).map((variant: any) => ({ ...variant, id: undefined, stock: 0, tiers: [] }));
      const result = await (context.client as any).rpc("admin_save_product", { p_product_id: null, p_expected_updated_at: null, p_product: product, p_variants: draftVariants });
      if (result.error) throw new RequestError("Không thể nhân bản sản phẩm.", 409);
      if (!documents.error && documents.data?.length) {
        await privileged.from("product_documents").insert(documents.data.map((document: any) => ({ ...document, product_id: result.data, variant_id: null })));
      }
      await audit(privileged, context.user.id, "product.duplicated", "product", result.data, { source_id: id }, { status: "draft" });
      invalidatePublicCatalog();
      revalidatePath("/admin/products");
      return NextResponse.json({ id: result.data }, { headers: privateHeaders });
    }

    if (action === "bulk-status") {
      const ids = Array.isArray(body.ids) ? body.ids.map(uuid).filter(Boolean) as string[] : [];
      if (!ids.length || ids.length > 100) throw new RequestError("Danh sách sản phẩm không hợp lệ.");
      const status = body.status === "active" ? "active" : body.status === "hidden" ? "hidden" : null;
      if (!status) throw new RequestError("Trạng thái không hợp lệ.");
      const permission = status === "active" ? "products.publish" : "products.hide";
      const context = await requirePermission(permission);
      if (status === "active") {
        const results: Array<{ id: string; ok: boolean; message?: string }> = [];
        for (const id of ids) {
          const result = await (context.client as any).rpc("publish_product", { p_product_id: id });
          results.push(result.error ? { id, ok: false, message: "Chưa đủ điều kiện xuất bản" } : { id, ok: true });
        }
        invalidatePublicCatalog();
        revalidatePath("/admin/products"); revalidatePath("/products", "layout");
        return NextResponse.json({ results }, { headers: privateHeaders });
      }
      const client = createPrivilegedSupabase();
      const result = await client.from("products").update({ status }).in("id", ids);
      if (result.error) throw new RequestError("Không thể cập nhật hàng loạt.", 409);
      await client.from("admin_audit_logs").insert(ids.map((id) => ({ actor_id: context.user.id, action: "product.hidden", entity_type: "product", entity_id: id, after_data: { status } })));
      invalidatePublicCatalog();
      revalidatePath("/admin/products"); revalidatePath("/products", "layout");
      return NextResponse.json({ results: ids.map((id) => ({ id, ok: true })) }, { headers: privateHeaders });
    }

    throw new RequestError("Thao tác không được hỗ trợ.", 400);
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json({ error: e.message }, { status: e.status, headers: privateHeaders });
  }
}
