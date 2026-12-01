import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const profile = loadLocalTypeScript("src/lib/auth/profile.ts");
const navigation = loadLocalTypeScript("src/lib/auth/navigation.ts");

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

test("return paths retain internal context and reject unsafe or protected destinations", () => {
  for (const path of ["https://outside.example", "//outside.example", "/%2F%2Foutside.example", "/auth/callback", "/auth%2fcallback", "/admin", "/%252fadmin", "/api/private", "javascript:alert(1)"]) {
    assert.equal(navigation.safeReturnPath(path), "/", path);
  }
  assert.equal(navigation.safeReturnPath("/products/arduino/uno?variant=blue#specs"), "/products/arduino/uno?variant=blue#specs");
  assert.equal(navigation.safeReturnPath("/cart?continue=https%3A%2F%2Foutside.example"), "/cart?continue=https%3A%2F%2Foutside.example");
  assert.equal(navigation.safeReturnPath("/checkout\\\\outside.example"), "/");
});
