import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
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
