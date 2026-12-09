import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { adminQueryKeys } = loadLocalTypeScript("src/lib/admin/query-keys.ts");

test("admin list cache keys include each server-result parameter", () => {
  const product = { page: "2", pageSize: "50", q: "sensor", sort: "name" };
  const baseOrder = { sort: "newest", page: 1, pageSize: 20 };
  const baseSourcing = { status: "", assigned: "", source: "", from: "", to: "", sort: "newest", page: 1 };

  assert.notDeepEqual(adminQueryKeys.products.list(product), adminQueryKeys.products.list({ ...product, page: "3" }));
  assert.notDeepEqual(adminQueryKeys.products.list(product), adminQueryKeys.products.list({ ...product, q: "module" }));
  assert.notDeepEqual(adminQueryKeys.orders.list(baseOrder, ""), adminQueryKeys.orders.list({ ...baseOrder, status: "new" }, ""));
  assert.notDeepEqual(adminQueryKeys.orders.list(baseOrder, "name"), adminQueryKeys.orders.list(baseOrder, "email"));
  assert.notDeepEqual(adminQueryKeys.sourcing.list(baseSourcing, ""), adminQueryKeys.sourcing.list({ ...baseSourcing, page: 2 }, ""));
});
