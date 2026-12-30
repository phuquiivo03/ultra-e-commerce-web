import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadLocalTypeScript } from "./load-typescript.mjs";
const { getProductDetail, productDetailFixtures } = loadLocalTypeScript(
  "src/data/product-detail/fixtures.ts",
);
const {
  selectedVariant,
  variantContent,
  purchaseProduct,
  availableOption,
  sectionLinks,
} = loadLocalTypeScript("src/lib/product-detail.ts");
const { unitPrice, lineTotal, quantityError, addCartItems } =
  loadLocalTypeScript("src/lib/pricing.ts");
const board = getProductDetail("esp32-s3-wroom");
const resistor = getProductDetail("resistor-10k");

test("all catalog products have canonical detail fixtures and real local resources", () => {
  assert.ok(productDetailFixtures.length >= 51);
  const inspect = (content) => {
    for (const image of [
      ...(content.images ?? []),
      ...(content.diagrams ?? []),
    ])
      assert.ok(existsSync(resolve("public", image.src.slice(1))), image.src);
    for (const document of content.documents ?? [])
      if (document.href?.startsWith("/"))
        assert.ok(
          existsSync(resolve("public", document.href.slice(1))),
          document.href,
        );
  };
  for (const product of productDetailFixtures) {
    assert.equal(product.demo, true);
    assert.equal(
      product.detailHref,
      `/products/${product.categoryId}/${product.slug}`,
    );
    assert.equal(product.reviews, undefined, "No fabricated reviews");
    inspect(product);
    Object.values(product.variantContent ?? {}).forEach(inspect);
  }
});
test("variant changes synchronize identity, media, specs, package, docs, stock and compatibility", () => {
  const n8 = selectedVariant(board, { version: "N8 — Flash 8 MB" });
  const n16 = selectedVariant(board, {
    version: "N16R8 — Flash 16 MB / PSRAM 8 MB",
  });
  assert.ok(n8 && n16);
  const first = variantContent(board, n8),
    second = variantContent(board, n16);
  for (const field of [
    "sku",
    "mpn",
    "images",
    "keySpecifications",
    "specificationGroups",
    "packageContents",
    "documents",
    "compatibleSlugs",
  ])
    assert.notDeepEqual(first[field], second[field], field);
  assert.equal(purchaseProduct(board, n16).price, 239000);
  assert.equal(purchaseProduct(board, n16).stock, 5);
  assert.notEqual(
    purchaseProduct(board, n8).id,
    purchaseProduct(board, n16).id,
  );
  assert.match(quantityError(purchaseProduct(board, n16), 10), /tối đa 5/);
  assert.equal(selectedVariant(board, {}), undefined);
});
test("two dimensions require a valid combination and disable absent options", () => {
  assert.equal(selectedVariant(resistor, { resistance: "10kΩ" }), undefined);
  assert.equal(
    availableOption(resistor, { resistance: "1kΩ" }, "power", "1/2W"),
    false,
  );
  assert.equal(availableOption(board, {}, "version", "N4 — Flash 4 MB"), false);
  assert.equal(
    selectedVariant(resistor, { resistance: "1kΩ", power: "1/2W" }),
    undefined,
  );
});
test("shared pricing updates across every quantity threshold and variant", () => {
  const product = purchaseProduct(resistor, resistor.variants[0]);
  for (const [quantity, expected] of [
    [10, 450],
    [90, 450],
    [100, 350],
    [990, 350],
    [1000, 250],
  ]) {
    assert.equal(unitPrice(product, quantity), expected);
    assert.equal(lineTotal(product, quantity), quantity * expected);
  }
  const halfWatt = purchaseProduct(resistor, resistor.variants[2]);
  assert.equal(unitPrice(halfWatt, 10), 800);
  assert.equal(unitPrice(halfWatt, 20), 700);
  assert.equal(unitPrice(halfWatt, 50), 600);
});
test("quantity validation covers minima, increments, invalid input and cumulative stock", () => {
  const product = purchaseProduct(resistor, resistor.variants[0]);
  for (const quantity of [
    0,
    -10,
    1,
    11,
    15,
    NaN,
    Infinity,
    10.5,
    Number.MAX_SAFE_INTEGER,
  ])
    assert.ok(quantityError(product, quantity));
  assert.equal(quantityError(product, 20), "");
  assert.ok(quantityError(product, 20, 1990));
  assert.ok(quantityError(getProductDetail("tcs34725"), 1));
});
test("bundle addition is atomic and quantities aggregate by variant with shared tier totals", () => {
  const resistorLine = {
    product: purchaseProduct(resistor, resistor.variants[0]),
    quantity: 50,
  };
  const a = addCartItems([], [resistorLine]);
  const b = addCartItems(a.cart, [resistorLine]);
  assert.equal(b.cart[0].quantity, 100);
  assert.equal(lineTotal(b.cart[0].product, b.cart[0].quantity), 35000);
  const failed = addCartItems(a.cart, [
    resistorLine,
    { product: getProductDetail("tcs34725"), quantity: 1 },
  ]);
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.cart, a.cart);
  assert.notEqual(a.cart, b.cart);
});
test("section navigation always includes the buying guide and only available technical tabs", () => {
  const sections = (product, variant) =>
    sectionLinks(product, variantContent(product, variant)).map(
      (section) => section.id,
    );
  const simple = sections(resistor, resistor.variants[0]);
  assert.ok(simple.includes("huong-dan-mua-hang"));
  assert.ok(!simple.includes("thong-so"));
  assert.ok(
    !simple.includes("so-do") &&
      !simple.includes("huong-dan") &&
      !simple.includes("tai-lieu"),
  );
  assert.ok(!sections(getProductDetail("soldering-station")).includes("so-do"));
  assert.ok(sections(board, board.variants[0]).includes("so-do"));
  assert.ok(sections(board, board.variants[0]).includes("tai-lieu"));
});
test("new styles consume existing colors and preserve global palette", () => {
  for (const path of [
    "src/app/(storefront)/products/[category]/[slug]/product-detail.css",
    "src/app/shopping-enhancements.css",
  ]) {
    const css = readFileSync(path, "utf8");
    assert.ok(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(css));
    assert.ok(!css.includes("font-family:"));
    assert.ok(!css.includes(":root"));
  }
});
