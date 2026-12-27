import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
const base = process.env.SUPABASE_BROWSER_BASE_URL ?? "http://127.0.0.1:3117";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Browser integration tests are local only");
const artifacts = "artifacts/database/ui";
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? {
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      }
    : {}),
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [],
  checks = [],
  accessibility = [];
let orderId;
page.on("pageerror", (error) => errors.push(error.message));
const database = new pg.Client({
  connectionString: "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
});
await database.connect();
const post = (path, data = {}, other = context) =>
  other.request.post(`${base}${path}`, { data, headers: { Origin: base } });
try {
  for (const [name, path] of [
    ["home", "/"],
    ["catalog", "/products"],
    ["category", "/products/esp32"],
    ["board", "/products/esp32/esp32-s3-wroom"],
    ["sensor", "/products/sensors/hc-sr04"],
  ]) {
    const response = await page.goto(base + path, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    assert.equal(response.status(), 200);
    await page.locator("main:visible").last().waitFor();
    if (path.includes("/products/") && path.split("/").length === 4)
      await page.locator(".pdp-page:visible").waitFor();
    else if (path.startsWith("/products"))
      await page.locator(".catalog-product-item:visible").first().waitFor();
    else if (path === "/")
      await page.locator(".product-card").first().waitFor();
    assert.ok(
      !(await page.locator("main:visible").last().textContent()).includes(
        "Đã xảy ra lỗi",
      ),
    );
    await page.screenshot({
      path: `${artifacts}/${name}-1440.png`,
      fullPage: true,
    });
    checks.push(`${name} server render`);
  }
  // URL-driven DB filters, pagination and browser history.
  await page.goto(base + "/products", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await expect(page.locator(".catalog-product-item:visible")).toHaveCount(12);
  await expect(
    page.locator(".catalog-pagination:visible").first(),
  ).toContainText("1–12");
  assert.equal(
    await page
      .locator(".catalog-desktop-filters:visible .catalog-filter-group")
      .count(),
    3,
  );
  const priceCounts = await page
    .locator(".catalog-desktop-filters:visible .catalog-filter-group")
    .first()
    .locator("small")
    .allTextContents();
  assert.ok(
    priceCounts.some((n) => Number(n) > 0),
    "Price facet counts must come from SQL",
  );
  await page.locator(".catalog-search input").fill("TEST-no-such-product");
  await page.locator(".catalog-search button").click();
  await page.waitForURL("**/*q=TEST-no-such-product*");
  await page
    .getByText("Không tìm thấy sản phẩm", { exact: false })
    .first()
    .waitFor()
    .catch(async () =>
      assert.equal(
        await page.locator(".catalog-product-item:visible").count(),
        0,
      ),
    );
  await page.goto(base + "/products?sort=price_asc&page=2", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await expect(page.locator(".catalog-product-item:visible")).toHaveCount(12);
  checks.push("bounded SQL pagination/search");
  await page.goto(base + "/products/sensors/hc-sr04", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page
    .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Mua ngay", exact: true })
    .first()
    .click();
  await page.waitForURL(base + "/checkout");
  await page.locator("#checkout-name").fill("Local browser integration");
  await page.locator("#checkout-phone").fill("0900000000");
  await page.locator("#checkout-city").click();
  await page.getByRole("option", { name: "Thành phố Hồ Chí Minh", exact: true }).click();
  await page.locator("#checkout-ward").click();
  await page.getByRole("option").first().click();
  await page.locator("#checkout-address").fill("Local test address only");
  await page.locator('input[name="shipping"]').first().check();
  await page.screenshot({
    path: `${artifacts}/checkout-1440.png`,
    fullPage: true,
  });
  const cartBefore = await page.evaluate(() =>
    localStorage.getItem("machmo.cart.v1"),
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url() === base + "/api/checkout" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Đặt hàng & nhận mã QR", exact: true }).click();
  const checkoutResponse = await responsePromise;
  const submitted = checkoutResponse.request().postDataJSON();
  const accepted = await checkoutResponse.json();
  assert.equal(checkoutResponse.status(), 200, JSON.stringify(accepted));
  orderId = accepted.order.id;
  assert.equal(accepted.order.paymentStatus, "pending");
  assert.ok(accepted.accessProof?.length >= 43);
  assert.ok(!("phone" in accepted.order));
  await page.waitForURL("**/checkout/payment/*");
  await page.goto(`${base}/checkout/success/${accepted.order.code}`);
  await page.getByRole("heading", { name: "Đặt hàng thành công!" }).waitFor();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Sao chép mã đơn hàng" }).click();
  await page.getByRole("status").getByText("Đã sao chép mã đơn hàng").waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    accepted.order.code,
    "copy action must use the complete order reference",
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("machmo.cart.v1")),
    cartBefore,
    "Buy Now must retain cart",
  );
  const storage = await page.evaluate(() => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
  }));
  const serialized = JSON.stringify(storage);
  for (const privateValue of [
    "0900000000",
    "Local test address only",
    "Local browser integration",
    accepted.accessProof,
  ])
    assert.ok(!serialized.includes(privateValue));
  checks.push(
    "real browser VietQR checkout; Buy Now preservation; no sensitive persistence",
  );
  const repeat = await post("/api/checkout", submitted);
  assert.equal(repeat.status(), 200);
  assert.equal((await repeat.json()).order.id, orderId);
  const changed = await post("/api/checkout", {
    ...submitted,
    expectedTotal: submitted.expectedTotal + 1,
  });
  assert.equal(changed.status(), 409);
  checks.push("HTTP idempotency and changed-payload rejection");
  const own = await post("/api/orders/lookup", { code: accepted.order.code });
  assert.equal(own.status(), 200);
  assert.match(own.headers()["cache-control"], /no-store/);
  const ownOrder = (await own.json()).order;
  assert.equal(ownOrder.recipientName, "Local browser integration");
  assert.equal(ownOrder.phone, "0900000000");
  assert.match(ownOrder.address, /Local test address only/);
  const other = await browser.newContext();
  const denied = await post(
    "/api/orders/lookup",
    { code: accepted.order.code, phone: "0900000000" },
    other,
  );
  assert.equal(denied.status(), 404);
  const authorized = await post(
    "/api/orders/lookup",
    { code: accepted.order.code, proof: accepted.accessProof },
    other,
  );
  assert.equal(authorized.status(), 200);
  assert.equal((await authorized.json()).order.phone, "0900000000");
  await other.close();
  checks.push("guest cookie/proof authorization; phone is not a credential");
  const cross = await context.request.post(base + "/api/checkout", {
    data: submitted,
    headers: { Origin: "https://untrusted.example" },
  });
  assert.equal(cross.status(), 403);
  const admin = await post("/api/admin/products/publish", {
    productId: accepted.order.items[0].productId,
  });
  assert.equal(admin.status(), 403);
  checks.push("CSRF and unauthenticated admin denial");
  await page.screenshot({
    path: `${artifacts}/confirmation-1440.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Hủy đơn hàng", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("button", { name: "Xác nhận hủy" }).click();
  await page.getByText("Đã hủy", { exact: true }).waitFor();
  const repeatedCancel = await post("/api/orders/cancel", {
    code: accepted.order.code,
  });
  assert.equal(repeatedCancel.status(), 200);
  checks.push("HTTP cancellation is repeatable");
  for (const path of [
    "/products",
    "/products/esp32/esp32-s3-wroom",
    "/cart",
    "/track-order",
  ]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + path, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.locator("main:visible").last().waitFor();
    if (path.includes("/products/") && path.split("/").length === 4)
      await page.locator(".pdp-page:visible").waitFor();
    else if (path.startsWith("/products"))
      await page.locator(".catalog-product-item:visible").first().waitFor();
    else if (path === "/")
      await page.locator(".product-card").first().waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
      `Horizontal overflow at ${path}`,
    );
    const result = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const serious = result.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact),
    );
    accessibility.push({
      path,
      serious: serious.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
      })),
    });
    await page.screenshot({
      path: `${artifacts}/${path.split("/").at(-1) || "home"}-390.png`,
      fullPage: true,
    });
  }
  assert.equal(
    accessibility.flatMap((r) => r.serious).length,
    0,
    JSON.stringify(accessibility),
  );
  checks.push("mobile overflow and accessibility checks");
  assert.deepEqual(errors, []);
  checks.push("no browser runtime errors");
  // Real private values must never appear in any browser JS chunk.
  const env = Object.fromEntries(
    readFileSync(".env.local", "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  const scripts = await page
    .locator("script[src]")
    .evaluateAll((nodes) => nodes.map((n) => n.src));
  for (const src of scripts) {
    const script = await (await context.request.get(src)).text();
    for (const key of ["SUPABASE_SERVICE_ROLE_KEY", "MACHMO_GUEST_SIGNING_KEY"])
      if (env[key])
        assert.ok(
          !script.includes(env[key]),
          `Server secret found in browser script: ${key}`,
        );
  }
  checks.push("browser chunk secret scan");
  await writeFile(
    "artifacts/database/browser.json",
    JSON.stringify(
      { checks, accessibility, errors, passed: checks.length },
      null,
      2,
    ) + "\n",
  );
  console.log(JSON.stringify({ passed: checks.length, checks, accessibility }));
} finally {
  if (orderId) {
    const row = (
      await database.query(
        "select lookup_code,user_id,guest_session_hash,inventory_status,status from public.orders where id=$1",
        [orderId],
      )
    ).rows[0];
    if (
      row?.inventory_status === "deducted" &&
      ["new", "confirmed"].includes(row.status)
    )
      await database.query("select public.cancel_order($1,$2,$3,null)", [
        row.lookup_code,
        row.user_id,
        row.guest_session_hash,
      ]);
    await database.query("begin");
    await database.query(
      "delete from private.checkout_requests where order_id=$1",
      [orderId],
    );
    await database.query("delete from public.orders where id=$1", [orderId]);
    await database.query("commit");
  }
  await database.end();
  await browser.close();
}
