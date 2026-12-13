import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { parseDiscountPercent, discountedPrice } = loadLocalTypeScript("src/lib/product-discount.ts");
const { catalogDto, detailDto } = loadLocalTypeScript("src/lib/catalog/dto.ts");
const { productFromRow } = loadLocalTypeScript("src/lib/admin/types.ts");
const { purchaseProduct } = loadLocalTypeScript("src/lib/product-detail.ts");
const { lineTotal } = loadLocalTypeScript("src/lib/pricing.ts");
const { cartSubtotal, couponResult } = loadLocalTypeScript("src/lib/shopping.ts");

const variant = (id, price, isDefault = false, compare_at_price = null) => ({ id, name: id, sku: id, price, compare_at_price, stock: 20, is_default: isDefault, is_active: true, min_order_qty: 1, quantity_step: 1 });
const row = {
  id: "product", name: "Discounted product", sku: "DISCOUNT", slug: "discount", tags: [],
  discount_percent: 25, specs: {}, selling_unit: "cái", package_contents: [], technical_warnings: [],
  variants: [variant("expensive", 200002, true), variant("cheap", 100002)], images: [],
};
const extras = { tiers: [{ variant_id: "expensive", min_qty: 10, price: 180002 }], documents: [], definitions: [], reviews: [] };

test("percentage validation accepts only whole percentages from zero to 100", () => {
  for (const value of [0, 1, 50, 100]) assert.equal(parseDiscountPercent(value), value);
  assert.equal(parseDiscountPercent(undefined), 0);
  for (const value of [null, "20", "", true, -1, 101, 10.5, NaN, Infinity]) assert.throws(() => parseDiscountPercent(value));
});

test("discount rounds payable unit prices to VND once and supports free products", () => {
  assert.equal(discountedPrice(100002, 25), 75002);
  assert.equal(discountedPrice(100002, 0), 100002);
  assert.equal(discountedPrice(100002, 100), 0);
  assert.equal(discountedPrice(0, 25), 0);
  assert.equal(discountedPrice(999999999999, 99), 10000000000);
});

test("catalog ranges retain list prices and exclude inactive variants", () => {
  const card = catalogDto({ ...row, variants: [...row.variants, { ...variant("hidden", 1), is_active: false }] });
  assert.equal(card.price, 75002);
  assert.equal(card.priceMax, 150002);
  assert.equal(card.originalPrice, 100002);
  assert.equal(card.originalPriceMax, 200002);
  assert.equal(card.variants[0].price, 150002);
  assert.equal(card.variants[0].originalPrice, 200002);
  assert.equal(productFromRow({ discount_percent: 25 }).discount_percent, 25);
  assert.equal(productFromRow({}).discount_percent, 0);
});

test("selected variants and quantity tiers apply product discount exactly once", () => {
  const detail = detailDto(row, extras);
  const selected = purchaseProduct(detail, detail.variants[0]);
  assert.equal(selected.price, 150002);
  assert.equal(selected.originalPrice, 200002);
  assert.equal(selected.originalPriceMax, undefined);
  assert.deepEqual(selected.pricingTiers, [{ minimum: 10, price: 135002, originalPrice: 180002 }]);
  assert.equal(lineTotal(selected, 10), 1350020);
  assert.equal(row.variants[0].price, 200002);
  const single = detailDto({ ...row, variants: [row.variants[0]] }, extras);
  assert.equal(lineTotal(purchaseProduct(single), 10), 1350020);
});

test("order vouchers calculate independently on the discounted merchandise subtotal", () => {
  const card = catalogDto(row);
  const subtotal = cartSubtotal([{ product: card, quantity: 2 }]);
  assert.equal(subtotal, 150004);
  const voucher = couponResult("MACHMO10", subtotal);
  assert.equal(voucher.error, "");
  assert.equal(voucher.discount, 15000);
  assert.equal(subtotal - voucher.discount, 135004);
  assert.equal(card.price, 75002);
});

test("zero discount restores base and tier prices; 100 percent retains original ranges", () => {
  const regular = detailDto({ ...row, discount_percent: 0 }, extras);
  assert.equal(regular.price, 100002);
  assert.equal(regular.originalPrice, undefined);
  assert.equal(regular.variants[0].pricingTiers[0].price, 180002);
  const free = catalogDto({ ...row, discount_percent: 100 });
  assert.equal(free.price, 0);
  assert.equal(free.priceMax, 0);
  assert.equal(free.originalPriceMax, 200002);
});

test("zero discount preserves legacy compare-at pricing for a single variant", () => {
  const legacyRow = {
    ...row,
    discount_percent: 0,
    variants: [variant("legacy", 100002, true, 125000)],
  };
  const card = catalogDto(legacyRow);
  assert.equal(card.price, 100002);
  assert.equal(card.originalPrice, 125000);
  assert.equal(card.variants, undefined);
});
