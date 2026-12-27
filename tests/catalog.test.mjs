import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { mockCatalogProducts: products } = loadLocalTypeScript(
  "src/data/catalog/mock-products.ts",
);
const { catalogCategories, getCatalogCategory } = loadLocalTypeScript(
  "src/data/catalog/mock-categories.ts",
);
const {
  emptyCatalogFilters,
  productsInCategory,
  getFilterDefinitions,
  filterCatalogProducts,
  sortCatalogProducts,
  paginateCatalogProducts,
  parseCatalogSearch,
  serializeCatalogState,
  toggleCatalogFilter,
  validatePriceRange,
  getFacetCounts,
  countCatalogFilters,
} = loadLocalTypeScript("src/lib/catalog.ts");
const arduino = productsInCategory(products, "arduino");
const category = getCatalogCategory("arduino");
const definitions = getFilterDefinitions(category, arduino);
const filters = (selected = {}, extra = {}) => ({
  ...emptyCatalogFilters(),
  selected,
  ...extra,
});

test("48 deterministic fixtures have unique IDs/SKUs, valid categories and available local images", () => {
  assert.equal(products.length, 48);
  assert.equal(new Set(products.map((product) => product.id)).size, 48);
  assert.equal(new Set(products.map((product) => product.sku)).size, 48);
  for (const product of products) {
    assert.ok(catalogCategories.some((item) => item.id === product.categoryId));
    assert.ok(Number.isSafeInteger(product.price) && product.price > 0);
    assert.ok(product.specifications.length <= 3);
    assert.equal(product.availability === "out-of-stock", product.stock === 0);
    if (product.image)
      assert.ok(
        existsSync(resolve("public", product.image.slice(1))),
        product.image,
      );
    if (product.originalPrice) assert.ok(product.originalPrice > product.price);
  }
});

test("category hierarchy partitions the dataset and Arduino spans two pages", () => {
  assert.equal(arduino.length, 28);
  assert.equal(productsInCategory(products, "esp32").length, 8);
  assert.equal(productsInCategory(products, "sensors").length, 8);
  assert.equal(productsInCategory(products, "power").length, 4);
  assert.equal(productsInCategory(products, "development-boards").length, 36);
  assert.equal(productsInCategory(products, "all").length, 48);
});

test("OR applies within a filter group", () => {
  const result = filterCatalogProducts(
    arduino,
    filters({ brand: ["Arduino", "MakerEdu"] }),
  );
  assert.equal(result.length, 14);
  assert.ok(
    result.every((product) => ["Arduino", "MakerEdu"].includes(product.brand)),
  );
});

test("AND applies across brand, origin, stock, logic and connectivity", () => {
  const result = filterCatalogProducts(
    arduino,
    filters(
      {
        brand: ["Arduino", "MakerEdu"],
        origin: ["original"],
        logic: ["5V"],
        connectivity: ["USB-C"],
      },
      { inStock: true },
    ),
  );
  assert.deepEqual(
    result.map((product) => product.slug),
    ["uno-r4-wifi", "uno-r4-minima"],
  );
});

test("custom prices validate negative, fractional and reversed ranges", () => {
  for (const [min, max] of [
    ["-1", "100"],
    ["1.5", "100"],
    ["500000", "100000"],
    ["NaN", ""],
  ])
    assert.ok(validatePriceRange(min, max));
  assert.equal(validatePriceRange("0", ""), "");
  assert.equal(validatePriceRange("100", "100"), "");
});

test("predefined price ranges have deterministic, non-overlapping boundaries", () => {
  const sample = [
    99999, 100000, 299999, 300000, 499999, 500000, 1000000, 1000001,
  ].map((price, index) => ({
    ...products[0],
    id: `boundary-${index}`,
    price,
    variants: undefined,
  }));
  assert.deepEqual(
    filterCatalogProducts(sample, filters({ price: ["under-100k"] })).map(
      (item) => item.price,
    ),
    [99999],
  );
  assert.deepEqual(
    filterCatalogProducts(sample, filters({ price: ["100k-300k"] })).map(
      (item) => item.price,
    ),
    [100000, 299999],
  );
  assert.deepEqual(
    filterCatalogProducts(sample, filters({ price: ["500k-1m"] })).map(
      (item) => item.price,
    ),
    [500000, 1000000],
  );
  assert.deepEqual(
    filterCatalogProducts(sample, filters({ price: ["over-1m"] })).map(
      (item) => item.price,
    ),
    [1000001],
  );
});

test("price filtering uses available variant prices and excludes sold-out variants", () => {
  const product = products.find((item) => item.slug === "esp32-s3-wroom");
  assert.equal(
    filterCatalogProducts(
      [product],
      filters({}, { minPrice: "139000", maxPrice: "139000" }),
    ).length,
    0,
  );
  assert.equal(
    filterCatalogProducts(
      [product],
      filters({}, { minPrice: "239000", maxPrice: "239000" }),
    ).length,
    1,
  );
});

test("search supports Vietnamese without accents and manufacturer specifications", () => {
  assert.deepEqual(
    filterCatalogProducts(products, filters(), "goc nghieng").map(
      (product) => product.slug,
    ),
    ["mpu6050"],
  );
  assert.equal(filterCatalogProducts(products, filters(), "RA4M1").length, 2);
  assert.equal(
    filterCatalogProducts(products, filters(), "MM-DEMO-048").length,
    1,
  );
});

test("all six sort modes work without mutating the source", () => {
  const before = products.map((product) => product.id);
  assert.deepEqual(
    sortCatalogProducts(products, "relevance").map((product) => product.id),
    before,
  );
  for (const mode of [
    "price_asc",
    "price_desc",
    "newest",
    "popular",
    "name_asc",
  ]) {
    const sorted = sortCatalogProducts(products, mode);
    for (let index = 1; index < sorted.length; index++) {
      const a = sorted[index - 1],
        b = sorted[index];
      if (mode === "price_asc") assert.ok(a.price <= b.price);
      if (mode === "price_desc") assert.ok(a.price >= b.price);
      if (mode === "newest") assert.ok(a.createdAt >= b.createdAt);
      if (mode === "popular") assert.ok(a.popularity >= b.popularity);
      if (mode === "name_asc")
        assert.ok(a.name.localeCompare(b.name, "vi", { numeric: true }) <= 0);
    }
  }
  assert.deepEqual(
    products.map((product) => product.id),
    before,
  );
});

test("pagination handles 24-item pages, empty results and out-of-range pages", () => {
  assert.equal(paginateCatalogProducts(arduino, 1).products.length, 24);
  assert.equal(paginateCatalogProducts(arduino, 2).products.length, 4);
  assert.equal(paginateCatalogProducts(arduino, 999).page, 2);
  assert.deepEqual(paginateCatalogProducts([], 100), {
    products: [],
    page: 1,
    totalPages: 1,
    total: 0,
  });
});

test("URL state round-trips filters, query, sorting, pagination and view", () => {
  const parsed = parseCatalogSearch(
    new URLSearchParams(
      "brand=Arduino&brand=Arduino&logic=5V&stock=1&sort=price_desc&page=2&view=list&q=UNO",
    ),
    category,
    definitions,
  );
  assert.deepEqual(parsed.filters.selected.brand, ["Arduino"]);
  assert.equal(parsed.page, 2);
  assert.equal(parsed.view, "list");
  assert.equal(parsed.sort, "price_desc");
  assert.deepEqual(
    parseCatalogSearch(
      new URLSearchParams(serializeCatalogState(parsed)),
      category,
      definitions,
    ),
    parsed,
  );
});

test("invalid and irrelevant URL options normalize to supported state", () => {
  const parsed = parseCatalogSearch(
    new URLSearchParams(
      "brand=Unknown&logic=12V&sort=invalid&page=-4&view=table&category=invalid&origin=original&ignored=true&min=500&max=100",
    ),
    category,
    definitions,
  );
  assert.equal(serializeCatalogState(parsed), "");
  assert.equal(parsed.page, 1);
});

test("custom prices replace presets and preserve a zero minimum", () => {
  const parsed = parseCatalogSearch(
    new URLSearchParams("price=under-100k&min=0&max=80000"),
    category,
    definitions,
  );
  assert.equal(parsed.filters.selected.price, undefined);
  assert.equal(parsed.filters.minPrice, "0");
  assert.equal(serializeCatalogState(parsed), "min=0&max=80000");
});

test("technical filter definitions change with the category", () => {
  assert.ok(definitions.some((definition) => definition.key === "mcu"));
  for (const [slug, expected, absent] of [
    ["sensors", "measurement", "mcu"],
    ["power", "supply", "protocol"],
    ["arduino-accessories", "interface", "mcu"],
  ]) {
    const result = getFilterDefinitions(
      getCatalogCategory(slug),
      productsInCategory(products, slug),
    );
    assert.ok(result.some((definition) => definition.key === expected));
    assert.ok(!result.some((definition) => definition.key === absent));
  }
});

test("facets keep other brands selectable when a brand is selected", () => {
  const counts = getFacetCounts(
    arduino,
    filters({ brand: ["Arduino"] }),
    definitions,
  );
  assert.equal(counts.brand.Arduino, 11);
  assert.equal(counts.brand.MakerEdu, 3);
});

test("chip toggles and reset counts are immutable", () => {
  const original = filters({ brand: ["Arduino"] }, { inStock: true });
  const next = toggleCatalogFilter(original, "brand", "MakerEdu");
  assert.deepEqual(original.selected.brand, ["Arduino"]);
  assert.equal(countCatalogFilters(next), 3);
  const removed = toggleCatalogFilter(next, "brand", "Arduino");
  assert.deepEqual(removed.selected.brand, ["MakerEdu"]);
  assert.equal(countCatalogFilters(emptyCatalogFilters()), 0);
});

test("catalog CSS reuses the existing palette without adding color literals", () => {
  const css = readFileSync("src/app/(storefront)/products/catalog.css", "utf8");
  assert.ok(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(css));
  assert.ok(!css.includes("font-family:"));
});
