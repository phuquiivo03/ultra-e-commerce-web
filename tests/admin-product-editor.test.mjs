import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import sanitizeHtml from "sanitize-html";
import { loadServer } from "./admin-orders/load-server.mjs";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { defaultVariant, normalizeDefaultVariant, syncPrimaryVariantSku, productFromRow } =
  loadLocalTypeScript("src/lib/admin/types.ts");
const { convertImageToWebp } =
  loadLocalTypeScript("src/lib/admin/media-processing.ts");

test("the generated first variant stays the single default and inherits the product SKU", () => {
  const variants = normalizeDefaultVariant([defaultVariant()]);
  const withSku = syncPrimaryVariantSku(variants, "", "MM-ESP32-001");
  assert.equal(withSku.length, 1);
  assert.equal(withSku[0].sku, "MM-ESP32-001");
  assert.equal(withSku[0].is_default, true);
});

test("default selection promotes an active variant and preserves a manually assigned primary SKU", () => {
  const variants = [
    { ...defaultVariant(), sku: "CUSTOM-001", is_default: false },
    { ...defaultVariant(), sku: "CUSTOM-002", is_default: false },
  ];
  const normalized = normalizeDefaultVariant(variants);
  assert.deepEqual(normalized.map((variant) => variant.is_default), [true, false]);
  assert.equal(syncPrimaryVariantSku(normalized, "PRODUCT-001", "PRODUCT-002")[0].sku, "CUSTOM-001");
});

test("reloaded variants keep the saved default first regardless of database row order", () => {
  const variants = [
    { ...defaultVariant(), id: "removed", sku: "REMOVED", is_active: false, is_default: false },
    { ...defaultVariant(), id: "extra", sku: "EXTRA", is_default: false },
    { ...defaultVariant(), id: "primary", sku: "PRODUCT-001", stock: 7, expected_stock: 7 },
  ];
  const normalized = normalizeDefaultVariant(variants);

  assert.deepEqual(normalized.map((variant) => variant.id), ["primary", "removed", "extra"]);
  assert.deepEqual(normalized.map((variant) => variant.is_default), [true, false, false]);
  assert.equal(normalized[0].expected_stock, 7);
  assert.equal(syncPrimaryVariantSku(normalized, "PRODUCT-001", "PRODUCT-002")[0].sku, "PRODUCT-002");
  assert.deepEqual(variants.map((variant) => variant.id), ["removed", "extra", "primary"]);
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

test("saving formatted descriptions preserves catalog content and supports clearing the description", async () => {
  const id = "6f45786d-18fd-479c-a02f-45a071a01dd2";
  const features = ["Cổng USB"];
  const content = loadServer("src/lib/articles/content.ts", {
    "./model": loadLocalTypeScript("src/lib/articles/model.ts"),
    "sanitize-html": { default: sanitizeHtml },
  });
  const security = loadServer("src/lib/server/security.ts", {
    "next/headers": {},
    "@/lib/auth/authorization": {},
    "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
    "./runtime-policy": loadLocalTypeScript("src/lib/server/runtime-policy.ts"),
  });
  let row = { updated_at: "version", catalog_content: { features } };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row }) };
  const { POST } = loadServer("src/app/api/admin/products/route.ts", {
    "next/server": { NextResponse: { json: Response.json } },
    "next/cache": { revalidatePath() {} },
    "@/lib/catalog/cache": { invalidatePublicCatalog() {} },
    "@/lib/auth/authorization": {
      requirePermission: async (permission) => {
        assert.equal(permission, "products.update");
        return { client: { rpc: async (_, input) => {
          row = { ...row, ...input.p_product };
          return { data: id };
        } } };
      },
    },
    "@/lib/supabase/server": { createPrivilegedSupabase: () => ({ from: () => query }) },
    "@/lib/admin/queries": {},
    "@/lib/server/security": security,
    "@/lib/articles/content": content,
    ...Object.fromEntries(["admin/types", "admin/articles", "catalog/dto", "product-tags", "product-discount"].map(
      (name) => [`@/lib/${name}`, loadLocalTypeScript(`src/lib/${name}.ts`)],
    )),
  });
  const save = (description, descriptionHtml) => POST(new Request("http://localhost/api/admin/products", {
    method: "POST",
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify({ id, product: { name: "Board", sku: "BOARD", description, description_html: descriptionHtml } }),
  }));
  const html = "<h2>USB</h2><p><strong>5 V</strong></p>";
  assert.equal((await save("USB\n\n5 V", html + "<script>unexpected</script>")).status, 200);
  assert.equal(row.description, "USB\n\n5 V");
  assert.deepEqual(row.catalog_content, { features, descriptionHtml: html });
  assert.equal(productFromRow(row).description_html, html);
  assert.equal((await save(row.description)).status, 200);
  assert.equal(row.catalog_content.descriptionHtml, html);
  assert.equal((await save("", "<p></p>")).status, 200);
  assert.deepEqual(row.catalog_content, { features });
});
