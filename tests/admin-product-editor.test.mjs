import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import sanitizeHtml from "sanitize-html";
import { loadServer } from "./admin-orders/load-server.mjs";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { defaultVariant, normalizeDefaultVariant, productFromRow } =
  loadLocalTypeScript("src/lib/admin/types.ts");
const { convertImageToWebp } =
  loadLocalTypeScript("src/lib/admin/media-processing.ts");
const { compatibleSpecs, effectiveSpecDefinitions } =
  loadLocalTypeScript("src/lib/spec-definitions.ts");

test("a category move keeps shared specs and excludes old keys and incompatible values", () => {
  const definitions = effectiveSpecDefinitions([
    { key: "weight", data_type: "number", category_id: null },
    { key: "enabled", data_type: "boolean", category_id: "parent" },
    { key: "port", data_type: "text", category_id: "parent" },
    { key: "port", data_type: "number", category_id: "destination" },
    { key: "pins", data_type: "number_array", category_id: "destination" },
    { key: "old_only", data_type: "text", category_id: "source" },
  ], ["destination", "parent"]);
  const types = new Map(definitions.map(({ key, data_type }) => [key, data_type]));
  const productSpecs = { weight: 0, enabled: false, port: "USB", old_only: "value" };
  assert.deepEqual(compatibleSpecs(productSpecs, types), { weight: 0, enabled: false });
  assert.equal(productSpecs.old_only, "value");
  assert.deepEqual(compatibleSpecs({ port: 2, pins: [1, 2], old_only: "variant" }, types), { port: 2, pins: [1, 2] });
  assert.deepEqual(compatibleSpecs({ pins: [1, "2"] }, types), {});
});

test("the generated first variant stays the single default", () => {
  const variants = normalizeDefaultVariant([defaultVariant()]);
  assert.equal(variants.length, 1);
  assert.equal(variants[0].is_default, true);
});

test("default selection promotes an active variant", () => {
  const variants = [
    { ...defaultVariant(), is_default: false },
    { ...defaultVariant(), is_default: false },
  ];
  const normalized = normalizeDefaultVariant(variants);
  assert.deepEqual(normalized.map((variant) => variant.is_default), [true, false]);
});

test("reloaded variants keep the saved default first regardless of database row order", () => {
  const variants = [
    { ...defaultVariant(), id: "removed", is_active: false, is_default: false },
    { ...defaultVariant(), id: "extra", is_default: false },
    { ...defaultVariant(), id: "primary", stock: 7, expected_stock: 7 },
  ];
  const normalized = normalizeDefaultVariant(variants);

  assert.deepEqual(normalized.map((variant) => variant.id), ["primary", "removed", "extra"]);
  assert.deepEqual(normalized.map((variant) => variant.is_default), [true, false, false]);
  assert.equal(normalized[0].expected_stock, 7);
  assert.deepEqual(variants.map((variant) => variant.id), ["removed", "extra", "primary"]);
});

test("admin product reloads omit inactive variants", () => {
  const removed = { ...defaultVariant(), id: "removed", is_active: false, is_default: false };
  const primary = { ...defaultVariant(), id: "primary", stock: 7 };

  const product = productFromRow({ product_variants: [removed, primary] });
  assert.deepEqual(product.variants.map(({ id }) => id), ["primary"]);
  assert.equal(product.variants[0].is_default, true);
  assert.deepEqual(productFromRow({ product_variants: [removed] }).variants, []);
});

test("uploaded JPEG and PNG bytes are encoded as WebP before Storage upload", async () => {
  const image = sharp({ create: { width: 2, height: 3, channels: 3, background: "#e35b20" } });
  for (const source of [await image.clone().jpeg().toBuffer(), await image.clone().png().toBuffer()]) {
    const webp = await convertImageToWebp(source);
    assert.equal(webp.toString("ascii", 0, 4), "RIFF");
    assert.equal(webp.toString("ascii", 8, 12), "WEBP");
    const metadata = await sharp(webp).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, 2);
    assert.equal(metadata.height, 3);
  }
});

test("reloaded images keep the lowest remaining sort order as the main image", () => {
  const images = [{ id: "third", sort_order: 3 }, { id: "second", sort_order: 1 }];
  const product = productFromRow({ product_images: images });
  assert.deepEqual(product.images.map(({ id }) => id), ["second", "third"]);
  assert.deepEqual(images.map(({ id }) => id), ["third", "second"]);
});

test("product saves and duplicates work without SKU and preserve category and descriptions", async () => {
  const id = "6f45786d-18fd-479c-a02f-45a071a01dd2";
  const categoryId = "1969654a-d2ba-472f-8290-1a31ab82cf22";
  const features = ["Cổng USB"];
  const content = loadServer("src/lib/articles/content.ts", {
    "./model": loadLocalTypeScript("src/lib/articles/model.ts"),
    "sanitize-html": { default: sanitizeHtml },
  });
  const security = loadServer("src/lib/server/security.ts", {
    "next/headers": {},
    "@/lib/auth/authorization": { AuthorizationError: class extends Error {} },
    "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
    "./runtime-policy": loadLocalTypeScript("src/lib/server/runtime-policy.ts"),
  });
  let row = { updated_at: "version", catalog_content: { features } };
  let saveError;
  let duplicatePayload;
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row }) };
  const { POST } = loadServer("src/app/api/admin/products/route.ts", {
    "next/server": { NextResponse: { json: Response.json } },
    "next/cache": { revalidatePath() {} },
    "@/lib/catalog/cache": { invalidatePublicCatalog() {} },
    "@/lib/auth/authorization": {
      requirePermission: async (permission) => {
        assert.ok(["products.update", "products.duplicate", "products.create"].includes(permission));
        return { user: { id }, client: { rpc: async (_, input) => {
          if (permission === "products.duplicate") {
            duplicatePayload = input;
            return { data: id };
          }
          if (saveError) return { error: saveError };
          row = { ...row, ...input.p_product };
          return { data: id };
        } } };
      },
    },
    "@/lib/supabase/server": { createPrivilegedSupabase: () => ({
      from: (table) => {
        if (table === "products") return query;
        if (table === "product_variants") return { select: (fields) => {
          assert.ok(!fields.split(",").includes("sku"));
          return { eq: async () => ({ data: [{ id, name: "Default", mpn: "MPN-1", price: 1000 }] }) };
        } };
        if (table === "product_documents") return { select: () => ({ eq: async () => ({ data: [] }) }) };
        assert.equal(table, "admin_audit_logs");
        return { insert: async () => ({}) };
      },
    }) },
    "@/lib/admin/queries": {},
    "@/lib/server/security": security,
    "@/lib/articles/content": content,
    ...Object.fromEntries(["admin/types", "admin/articles", "admin/inventory", "catalog/dto", "product-tags", "product-discount"].map(
      (name) => [`@/lib/${name}`, loadLocalTypeScript(`src/lib/${name}.ts`)],
    )),
  });
  const save = (description, descriptionHtml) => POST(new Request("http://localhost/api/admin/products", {
    method: "POST",
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify({ id, product: { name: "Board", category_id: categoryId, description, description_html: descriptionHtml } }),
  }));
  const html = "<h2>USB</h2><p><strong>5 V</strong></p>";
  assert.equal((await save("USB\n\n5 V", html + "<script>unexpected</script>")).status, 200);
  assert.equal(row.category_id, categoryId);
  assert.equal(row.description, "USB\n\n5 V");
  assert.deepEqual(row.catalog_content, { features, descriptionHtml: html });
  assert.equal(productFromRow(row).description_html, html);
  assert.equal((await save(row.description)).status, 200);
  assert.equal(row.catalog_content.descriptionHtml, html);
  assert.equal((await save("", "<p></p>")).status, 200);
  assert.deepEqual(row.catalog_content, { features });

  saveError = { code: "23514", message: "REQUIRED_SPEC_MISSING: voltage" };
  const missingSpec = await save("");
  assert.equal(missingSpec.status, 400);
  assert.match((await missingSpec.json()).error, /thông số bắt buộc.*voltage/i);
  saveError = { code: "P0001", message: "PUBLISH_ACTIVE_CATEGORY_REQUIRED" };
  const hiddenCategory = await save("");
  assert.equal(hiddenCategory.status, 400);
  assert.match((await hiddenCategory.json()).error, /danh mục đang hiển thị/i);

  const duplicated = await POST(new Request("http://localhost/api/admin/products", {
    method: "POST",
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify({ action: "duplicate", id }),
  }));
  assert.equal(duplicated.status, 200);
  assert.match(duplicatePayload.p_product.slug, /^board-copy-/);
  assert.equal(duplicatePayload.p_product.status, "draft");
  assert.equal(duplicatePayload.p_product_id, null);
  assert.ok(!("sku" in duplicatePayload.p_product));
  assert.deepEqual(duplicatePayload.p_variants, [
    { id: undefined, name: "Default", mpn: "MPN-1", price: 1000, stock: 0, tiers: [] },
  ]);
});
