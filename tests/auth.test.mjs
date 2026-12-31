import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const profile = loadLocalTypeScript("src/lib/auth/profile.ts");
const navigation = loadLocalTypeScript("src/lib/auth/navigation.ts");
const { sourcingPermissions } = loadLocalTypeScript("src/lib/sourcing/model.ts");
const { p1Permissions } = loadLocalTypeScript("src/lib/admin/orders/operations.ts");
const { permissions } = loadLocalTypeScript("src/lib/auth/permissions.ts");

test("RBAC permission identifiers are unique and match the seeded capability set", () => {
  assert.equal(new Set(permissions).size, permissions.length);
  assert.deepEqual(permissions, [
    "admin.access", "products.read", "products.export", "products.create", "products.update",
    "products.publish", "products.hide", "products.duplicate", "products.delete",
    "products.pricing.manage", "inventory.manage", "categories.manage", "brands.manage",
    "specifications.manage", "media.manage", "roles.manage", "vouchers.manage", "articles.manage",
    "employees.manage",
    "orders.read", "orders.create_store", "orders.confirm", "orders.pack", "orders.ship", "orders.complete", "orders.cancel",
    "orders.notes.read", "orders.notes.manage", "orders.payment.manage", "orders.activity.read", ...p1Permissions, ...sourcingPermissions,
  ]);
});

test("Vietnamese phone numbers normalize to one ten-digit form", () => {
  for (const input of ["0912 345 678", "0912-345-678", "+84 912 345 678", "84912345678", "0084 (912) 345-678"]) {
    assert.equal(profile.normalizeVietnamesePhone(input), "0912345678");
  }
  assert.equal(profile.normalizeVietnamesePhone("028 3822 1234"), null);
  assert.equal(profile.normalizeVietnamesePhone("0912abc678"), null);
});

test("profile validation supports Vietnamese names and requires all delivery fields", () => {
  const valid = profile.validateProfile({
    full_name: "  Nguyễn   Thị Ánh  ", phone: "+84 912 345 678", address: "  12 Đường Lê Lợi  ",
  });
  assert.deepEqual(valid, { success: true, data: { full_name: "Nguyễn Thị Ánh", phone: "0912345678", address: "12 Đường Lê Lợi" } });
  assert.equal(profile.isProfileComplete(valid.data), true);
  assert.equal(profile.isProfileComplete({ full_name: "Nguyễn Ánh", phone: "", address: "Hồ Chí Minh" }), false);
  assert.equal(profile.isProfileComplete({ full_name: "", phone: "0912345678", address: "Hồ Chí Minh" }), false);
  assert.equal(profile.isProfileComplete(null), false);
});

test("delivery saves require both location codes while legacy profiles stay complete", () => {
  const contact = { full_name: "Nguyễn Thị Ánh", phone: "0912345678", address: "12 Đường Lê Lợi" };
  assert.equal(profile.isProfileComplete(contact), true);
  const missing = profile.validateDeliveryProfile(contact);
  assert.equal(missing.success, false);
  assert.deepEqual(Object.keys(missing.errors), ["province_code", "ward_code"]);

  const delivery = { ...contact, province_code: "79", ward_code: "26734" };
  assert.deepEqual(profile.validateDeliveryProfile(delivery), { success: true, data: delivery });
  assert.equal(profile.validateDeliveryProfile({ ...delivery, ward_code: "0" }).success, false);
});

test("return paths retain internal context and reject unsafe or protected destinations", () => {
  for (const path of ["https://outside.example", "//outside.example", "/%2F%2Foutside.example", "/auth/callback", "/auth%2fcallback", "/api/private", "javascript:alert(1)"]) {
    assert.equal(navigation.safeReturnPath(path), "/", path);
  }
  assert.equal(navigation.safeReturnPath("/products/arduino/uno?variant=blue#specs"), "/products/arduino/uno?variant=blue#specs");
  assert.equal(navigation.safeReturnPath("/admin"), "/admin");
  assert.equal(navigation.safeReturnPath("/cart?continue=https%3A%2F%2Foutside.example"), "/cart?continue=https%3A%2F%2Foutside.example");
  assert.equal(navigation.safeReturnPath("/checkout\\\\outside.example"), "/");
});
