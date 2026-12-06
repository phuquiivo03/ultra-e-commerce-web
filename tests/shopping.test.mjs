import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadLocalTypeScript } from "./load-typescript.mjs";
const { getProductDetail } = loadLocalTypeScript(
  "src/data/product-detail/fixtures.ts",
);
const { purchaseProduct } = loadLocalTypeScript("src/lib/product-detail.ts");
const shopping = loadLocalTypeScript("src/lib/shopping.ts");
const { addCartItems } = loadLocalTypeScript("src/lib/pricing.ts");
const { registerShoppingProducts } = loadLocalTypeScript("src/lib/shopping-catalog.ts");
const { productDetailFixtures } = loadLocalTypeScript("src/data/product-detail/fixtures.ts");
registerShoppingProducts(productDetailFixtures.flatMap(p=>p.variants?.length?p.variants.map(v=>purchaseProduct(p,v)):[purchaseProduct(p)]));
const resistor = getProductDetail("resistor-10k");
const line = (quantity = 20, index = 0) => ({
  product: purchaseProduct(resistor, resistor.variants[index]),
  quantity,
});
const session = { source: "cart", id: "session-1", items: [line()] };

test("persistence stores references and selections, rejects corrupt and duplicate entries", () => {
  const raw = shopping.serializeCart([{ ...line(), selected: false }]);
  assert.deepEqual(Object.keys(JSON.parse(raw).lines[0]).sort(), [
    "id",
    "quantity",
    "selected",
  ]);
  assert.equal(shopping.restoreCart(raw)[0].selected, false);
  assert.equal(shopping.restoreCart(raw)[0].product.sku, line().product.sku);
  for (const invalid of [
    null,
    "{",
    "null",
    '{"version":2,"lines":[]}',
    '{"version":1,"lines":[null,{"id":"missing","quantity":3}]}',
  ])
    assert.deepEqual(shopping.restoreCart(invalid), []);
  const saved = JSON.parse(raw);
  saved.lines.push(saved.lines[0]);
  assert.equal(shopping.restoreCart(JSON.stringify(saved)).length, 1);
  assert.deepEqual(
    shopping.restoreCheckout(shopping.serializeCheckout(session)),
    { ...session, items: [{ ...line(), selected: true }] },
  );
});
test("variant lines merge by canonical identity; pricing and selection survive repeated additions", () => {
  const a = addCartItems(
    [{ ...line(), selected: false }],
    [line(20), line(10, 1)],
  );
  assert.equal(a.cart.length, 2);
  assert.equal(a.cart[0].quantity, 40);
  assert.equal(a.cart[0].selected, false);
  assert.equal(shopping.cartSubtotal(a.cart), 22500);
  assert.equal(shopping.selectionError([line(2010)]).includes("tối đa"), true);
  assert.ok(shopping.selectionError([]));
});
test("partial checkout removes only ordered quantity and Buy Now preserves every cart line", () => {
  const cart = [line(50), { ...line(10, 1), selected: false }];
  const remaining = shopping.completeCart(cart, session);
  assert.equal(remaining[0].quantity, 30);
  assert.equal(remaining[1].selected, false);
  assert.deepEqual(
    shopping.completeCart(cart, { ...session, source: "buy_now" }),
    cart,
  );
});
test("coupons cover valid, invalid, expired, minimum and cap with integer nonnegative totals", () => {
  assert.equal(shopping.couponResult("machmo10", 120000).discount, 12000);
  assert.equal(shopping.couponResult("MACHMO10", 1000000).discount, 50000);
  for (const [code, total] of [
    ["BAD", 100000],
    ["HETHAN", 100000],
    ["MACHMO10", 100],
  ])
    assert.ok(shopping.couponResult(code, total).error);
  assert.deepEqual(shopping.checkoutTotals([line(1000)], 25000, "MACHMO10"), {
    subtotal: 250000,
    shippingFee: 25000,
    discount: 25000,
    total: 250000,
  });
  assert.equal(shopping.cartSubtotal([{ ...line(), quantity: -10 }]), 0);
});
test("order snapshots freeze pricing, split statuses and contain no customer information", () => {
  const order = shopping.createOrderSnapshot(
    session,
    "standard",
    "cod",
    "",
    "MM-TEST",
    new Date("2026-12-01T00:00:00Z"),
  );
  assert.equal(order.paymentStatus, "unpaid");
  assert.equal(order.status, "pending_confirmation");
  assert.equal(order.total, 34000);
  const before = order.items[0].unitPrice;
  const product = session.items[0].product;
  const original = product.price;
  product.price = 999999;
  assert.equal(order.items[0].unitPrice, before);
  product.price = original;
  for (const key of ["name", "phone", "address", "invoice", "taxId", "email"])
    assert.equal(order[key], undefined);
  assert.throws(() =>
    shopping.createOrderSnapshot(
      { ...session, items: [] },
      "standard",
      "online",
      "",
      "MM-FAIL",
    ),
  );
});
test("checkout validation is conditional and retains invoice privacy boundaries", () => {
  const fields = {
    name: "Người thử",
    phone: "0901234567",
    email: "",
    city: "hcm",
    ward: "Phường Sài Gòn",
    address: "12 Đường thử",
    note: "",
    invoice: false,
    company: "",
    taxId: "",
    invoiceAddress: "",
    invoiceEmail: "",
  };
  assert.deepEqual(shopping.validateCheckout(fields), {});
  assert.equal(
    Object.keys(shopping.validateCheckout({ ...fields, invoice: true })).length,
    4,
  );
  assert.ok(
    shopping.validateCheckout({ ...fields, phone: "bad", email: "bad" }).phone,
  );
});
const service = loadLocalTypeScript("src/lib/mock-shopping-service.ts");
const fields = {
  name: "Khách mẫu",
  phone: "0901234567",
  email: "",
  city: "hcm",
  ward: "Phường Sài Gòn",
  address: "12 Đường thử",
  note: "",
  invoice: false,
  company: "Secret company",
  taxId: "1234567890",
  invoiceAddress: "Private address",
  invoiceEmail: "invoice@example.test",
};
test("mock service validates shipping, omits hidden invoice fields, preserves order on failures and retries", async (t) => {
  t.mock.method(globalThis, "fetch", async (path) =>
    new Response(await readFile(new URL(`../public${path}`, import.meta.url))),
  );
  assert.equal(service.checkoutPayload(fields).invoice, undefined);
  assert.ok(service.checkoutPayload({ ...fields, invoice: true }).invoice);
  const input = {
    session,
    fields,
    shippingId: "standard",
    paymentMethod: "online",
    coupon: "",
    orders: [],
  };
  await assert.rejects(
    service.submitMockOrder({ ...input, simulateFailure: true }),
    /Chưa tạo đơn/,
  );
  await assert.rejects(
    service.submitMockOrder({
      ...input,
      fields: { ...fields, city: "remote", ward: "Địa chỉ thử nghiệm" },
    }),
    /chưa được hỗ trợ/,
  );
  await assert.rejects(
    service.submitMockOrder({
      ...input,
      fields: { ...fields, ward: "Phường không thuộc tỉnh đã chọn" },
    }),
    /chưa được hỗ trợ/,
  );
  const otherWard = await service.submitMockOrder({
    ...input,
    fields: { ...fields, ward: "Phường Thủ Dầu Một" },
  });
  assert.equal(otherWard.shippingName, "Giao hàng tiêu chuẩn");
  const order = await service.submitMockOrder(input);
  assert.equal(
    (await service.submitMockOrder({ ...input, orders: [order] })).id,
    order.id,
  );
  const failed = service.simulatePayment(order, "failed");
  const retry = service.retryMockPayment(failed);
  assert.equal(retry.id, order.id);
  assert.equal(retry.paymentStatus, "pending");
  assert.equal(retry.status, "pending_confirmation");
  const paid = service.simulatePayment(retry, "paid");
  assert.equal(service.simulatePayment(paid, "failed").paymentStatus, "paid");
  assert.equal(
    service.simulateOrderStatus(
      { ...order, paymentMethod: "cod", paymentStatus: "unpaid" },
      "delivered",
    ).paymentStatus,
    "paid",
  );
});
