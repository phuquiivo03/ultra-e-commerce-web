/* eslint-disable @typescript-eslint/no-explicit-any */
import { invalidateCatalogCategories, invalidatePublicCatalog } from "@/lib/catalog/cache";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/authorization";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import { checkOrigin, privateHeaders, publicError, readJson, RequestError } from "@/lib/server/security";
import { slugify } from "@/lib/admin/types";
import { getAdminReferences } from "@/lib/admin/queries";

function id(value: unknown) { return typeof value === "string" && /^[-a-f0-9]{36}$/i.test(value) ? value : null; }
function text(value: unknown, max: number) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function auditPayload(value: unknown): any { return value && typeof value === "object" ? value : {}; }

export async function POST(request: Request) {
  try {
    checkOrigin(request); const body = await readJson(request, 32_000); const action = text(body.action, 30); const entityId = id(body.id); const client = createPrivilegedSupabase();
    if (action === "list") {
      await requirePermission("products.read");
      return NextResponse.json(await getAdminReferences(), { headers: privateHeaders });
    }
    if (action === "category-save") {
      const context = await requirePermission("categories.manage"); const name = text(body.name, 160); const slug = slugify(text(body.slug, 160) || name); const parentId = id(body.parent_id);
      if (!name || !slug) throw new RequestError("Tên và đường dẫn danh mục là bắt buộc.");
      if (entityId && parentId === entityId) throw new RequestError("Danh mục không thể là cha của chính nó.");
      const before = entityId ? await client.from("categories").select("*").eq("id", entityId).maybeSingle() : null;
      const values = { name, slug, parent_id: parentId, description: text(body.description, 1000), sort_order: Math.max(0, Math.floor(Number(body.sort_order) || 0)), is_active: body.is_active !== false };
      const result = entityId ? await client.from("categories").update(values).eq("id", entityId).select("id").single() : await client.from("categories").insert(values).select("id").single();
      if (result.error) throw new RequestError(result.error.code === "23505" ? "Đường dẫn danh mục đã tồn tại." : "Không thể lưu danh mục.", 409);
      await client.from("admin_audit_logs").insert({ actor_id: context.user.id, action: entityId ? "category.updated" : "category.created", entity_type: "category", entity_id: result.data.id, before_data: auditPayload(before?.data), after_data: values });
      invalidateCatalogCategories();
      revalidatePath("/admin/categories"); revalidatePath("/products", "layout"); return NextResponse.json({ id: result.data.id }, { headers: privateHeaders });
    }
    if (action === "brand-save") {
      const context = await requirePermission("brands.manage"); const name = text(body.name, 160); const slug = slugify(text(body.slug, 160) || name); if (!name || !slug) throw new RequestError("Tên và đường dẫn thương hiệu là bắt buộc.");
      const before = entityId ? await client.from("brands").select("*").eq("id", entityId).maybeSingle() : null; const values = { name, slug, website_url: text(body.website_url, 500) || null };
      if (values.website_url && !/^https?:\/\//i.test(values.website_url)) throw new RequestError("Website phải bắt đầu bằng http:// hoặc https://.");
      const result = entityId ? await client.from("brands").update(values).eq("id", entityId).select("id").single() : await client.from("brands").insert(values).select("id").single();
      if (result.error) throw new RequestError(result.error.code === "23505" ? "Đường dẫn thương hiệu đã tồn tại." : "Không thể lưu thương hiệu.", 409);
      await client.from("admin_audit_logs").insert({ actor_id: context.user.id, action: entityId ? "brand.updated" : "brand.created", entity_type: "brand", entity_id: result.data.id, before_data: auditPayload(before?.data), after_data: values });
      invalidatePublicCatalog();
      revalidatePath("/admin/brands"); revalidatePath("/products", "layout"); return NextResponse.json({ id: result.data.id }, { headers: privateHeaders });
    }
    if (action === "spec-save") {
      const context = await requirePermission("specifications.manage");
      const allCategories = body.category_id === "all";
      const categoryId = allCategories ? null : id(body.category_id);
      const key = text(body.key, 80).toLowerCase().replace(/[^a-z0-9_]+/g, "_"); const label = text(body.label, 160); const dataType = ["text", "number", "boolean", "text_array", "number_array"].includes(text(body.data_type, 30)) ? text(body.data_type, 30) : "text";
      if ((!allCategories && !categoryId) || !key || !label) throw new RequestError("Danh mục, mã và nhãn thông số là bắt buộc.");
      const values = { category_id: categoryId, key, label, data_type: dataType, unit: text(body.unit, 30) || null, group_name: text(body.group_name, 80) || null, sort_order: Math.max(0, Math.floor(Number(body.sort_order) || 0)), is_filterable: body.is_filterable !== false, is_highlighted: Boolean(body.is_highlighted), is_required: Boolean(body.is_required), allowed_values: Array.isArray(body.allowed_values) ? body.allowed_values.slice(0, 100) : [] };
      const before = entityId ? await client.from("spec_definitions").select("*").eq("id", entityId).maybeSingle() : null; const result = entityId ? await client.from("spec_definitions").update(values).eq("id", entityId).select("id").single() : await client.from("spec_definitions").insert(values).select("id").single();
      if (result.error) throw new RequestError(result.error.code === "23505" ? "Mã thông số đã tồn tại trong phạm vi đã chọn." : "Không thể lưu định nghĩa.", 409);
      await client.from("admin_audit_logs").insert({ actor_id: context.user.id, action: entityId ? "spec_definition.updated" : "spec_definition.created", entity_type: "spec_definition", entity_id: result.data.id, before_data: auditPayload(before?.data), after_data: values });
      invalidatePublicCatalog();
      revalidatePath("/admin/spec-definitions"); return NextResponse.json({ id: result.data.id }, { headers: privateHeaders });
    }
    throw new RequestError("Thao tác không được hỗ trợ.");
  } catch (error) { const e = publicError(error); return NextResponse.json({ error: e.message }, { status: e.status, headers: privateHeaders }); }
}
