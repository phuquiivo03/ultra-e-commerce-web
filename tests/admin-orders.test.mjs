import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";
const {
  parseOrderFilters,
  orderFilterQuery,
  businessDate,
  operationBlock,
  cancellationAllowed,
} = loadLocalTypeScript("src/lib/admin/orders/model.ts");

test("order filters reject injection, invalid dates and unbounded pagination", () => {
  const filters = parseOrderFilters({
    status: "new),status.eq.delivered",
    paymentMethod: "x",
    paymentStatus: "paid.or.true",
    sort: "total;drop table orders",
    page: "1.5",
    pageSize: "100000",
    from: "2026-02-30",
    to: "<script>",
    shippingMethod: "bad",
  });
  assert.equal(filters.status, undefined);
  assert.equal(filters.paymentMethod, undefined);
  assert.equal(filters.paymentStatus, undefined);
  assert.equal(filters.shippingMethod, undefined);
  assert.equal(filters.sort, "newest");
  assert.equal(filters.page, 1);
  assert.equal(filters.pageSize, 20);
  assert.equal(filters.from, undefined);
  assert.equal(filters.to, undefined);
});
test("validated filters round trip without sensitive search values", () => {
  const filters = parseOrderFilters({
    status: "packing",
    paymentMethod: "cod",
    paymentStatus: "pending",
    sort: "total_desc",
    page: "3",
    pageSize: "50",
    from: "2026-12-05",
    to: "2026-12-01",
    q: "0912345678",
    email: "customer@example.com",
    search: "private",
  });
  assert.equal(filters.from, "2026-12-01");
  assert.equal(filters.to, "2026-12-05");
  const query = orderFilterQuery(filters);
  assert.ok(!query.includes("0912345678"));
  assert.ok(!query.includes("customer"));
  assert.ok(!query.includes("private"));
  assert.deepEqual(
    parseOrderFilters(Object.fromEntries(new URLSearchParams(query))),
    filters,
  );
});
test("business day flips at midnight in Vietnam rather than UTC", () => {
  assert.equal(businessDate(new Date("2026-12-04T16:59:59Z")), "2026-12-04");
  assert.equal(businessDate(new Date("2026-12-04T17:00:00Z")), "2026-12-05");
});
test("fulfillment presentation requires deducted inventory and verified bank payment", () => {
  const cod = {
    payment_method: "cod",
    payment_status: "pending",
    inventory_status: "deducted",
  };
  assert.equal(operationBlock(cod), null);
  assert.ok(operationBlock({ ...cod, payment_method: "bank_transfer" }));
  assert.equal(
    operationBlock({
      ...cod,
      payment_method: "bank_transfer",
      payment_status: "paid",
    }),
    null,
  );
  assert.ok(operationBlock({ ...cod, inventory_status: "legacy" }));
  assert.ok(operationBlock({ ...cod, payment_method: "store" }));
  assert.ok(operationBlock({ ...cod, payment_method: "unknown" }));
});
test("cancellation presentation permits unpaid packing and prevents paid, terminal and legacy orders", () => {
  const order = {
    status: "new",
    payment_status: "pending",
    inventory_status: "deducted",
  };
  for (const status of ["new", "confirmed", "packing"])
    assert.equal(cancellationAllowed({ ...order, status }), true);
  for (const status of ["shipping", "delivered", "cancelled"])
    assert.equal(cancellationAllowed({ ...order, status }), false);
  assert.equal(
    cancellationAllowed({ ...order, payment_status: "paid" }),
    false,
  );
  assert.equal(
    cancellationAllowed({ ...order, inventory_status: "legacy" }),
    false,
  );
});
