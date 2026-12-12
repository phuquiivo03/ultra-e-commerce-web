import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { parseProductTags } = loadLocalTypeScript("src/lib/product-tags.ts");
const { productFromRow } = loadLocalTypeScript("src/lib/admin/types.ts");
const { catalogDto } = loadLocalTypeScript("src/lib/catalog/dto.ts");

test("tags normalize Vietnamese text, whitespace and duplicates while keeping display order", () => {
  assert.deepEqual(
    parseProductTags(["  Mới ", "Bán   chạy", "mới", "", "Ưu đãi", "Bán chạy"]),
    ["Mới", "Bán chạy", "Ưu đãi"],
  );
});

test("tag validation rejects invalid types, too many labels and oversized text", () => {
  for (const value of ["Mới", {}, [null], [1], ["1", "2", "3", "4"], ["a".repeat(25)]]) {
    assert.throws(() => parseProductTags(value));
  }
  assert.deepEqual(parseProductTags(["a".repeat(24)]), ["a".repeat(24)]);
  assert.deepEqual(parseProductTags(["✨".repeat(24)]), ["✨".repeat(24)]);
  assert.deepEqual(parseProductTags(undefined), []);
  assert.deepEqual(parseProductTags([]), []);
});

test("admin reloads and storefront cards receive saved tags, with empty legacy products supported", () => {
  const row = { id: "product", tags: ["Mới", "Ưu đãi"], variants: [], images: [], specs: {} };
  assert.deepEqual(productFromRow(row).tags, row.tags);
  assert.deepEqual(catalogDto(row).tags, row.tags);
  assert.deepEqual(productFromRow({}).tags, []);
  assert.deepEqual(catalogDto({ ...row, tags: undefined }).tags, []);
});
