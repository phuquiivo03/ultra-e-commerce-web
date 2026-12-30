import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
const requireTools = createRequire(
  resolve(
    process.env.VALIDATION_TOOLS_DIR ?? "/tmp/machmo-validation/node_modules",
    "validation.cjs",
  ),
);
const { chromium } = requireTools("playwright");
const AxeBuilder = requireTools("@axe-core/playwright").default;
const base = process.env.CATALOG_BASE_URL ?? "http://127.0.0.1:3108";
const directory = resolve("artifacts/product-detail");
mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? {
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      }
    : {}),
});
const resume =
  Boolean(process.env.PDP_SCOPE) &&
  existsSync(resolve(directory, "validation.json"))
    ? JSON.parse(readFileSync(resolve(directory, "validation.json"), "utf8"))
    : null;
const checks = resume?.checks.filter((check) => check.status === "PASS") ?? [],
  errors = [],
  backendRequests = [],
  accessibility = resume?.accessibility ?? [];
const scenarios = {
  board: "/products/esp32/esp32-s3-wroom",
  resistor: "/products/passives/resistor-10k",
  sensor: "/products/sensors/dht11",
  tool: "/products/tools/soldering-station",
  unavailable: "/products/sensors/tcs34725",
};
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
});
function dismissWelcome() {
  sessionStorage.setItem("volt.grand-opening.dismissed.v1", "1");
}
await context.addInitScript(dismissWelcome);
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => {
  if (/supabase|\/api\//i.test(request.url()))
    backendRequests.push(request.url());
});
async function run(name, callback) {
  if (process.env.PDP_SCOPE === "touch" && !name.startsWith("Touch device:")) return;
  if (
    process.env.PDP_SCOPE === "responsive" &&
    !name.startsWith("G +") &&
    !name.startsWith("Touch device:")
  )
    return;
  await callback();
  checks.push({ name, status: "PASS" });
  console.log("PASS", name);
}
async function open(name) {
  await page.goto(base + (scenarios[name] ?? name), {
    waitUntil: "networkidle",
  });
  await page.locator(".pdp-overview").waitFor();
}
async function audit(name) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const violations = result.violations.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map((node) => ({
      html: node.html,
      summary: node.failureSummary,
    })),
  }));
  const previousAudit = accessibility.findIndex((entry) => entry.name === name);
  if (previousAudit >= 0) accessibility[previousAudit] = { name, violations };
  else accessibility.push({ name, violations });
  assert.deepEqual(violations, [], name);
}
const quantity = () =>
  page
    .locator(".pdp-purchase")
    .getByRole("spinbutton", { name: "Số lượng", exact: true });
const add = () =>
  page
    .locator(".pdp-purchase-actions")
    .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true });
async function chooseResistor() {
  await page.getByRole("radio", { name: "10kΩ", exact: true }).check();
  await page.getByRole("radio", { name: "1/4W", exact: true }).check();
}
async function cart() {
  await page.locator("#gio-hang").click();
  return page.locator(".shopping-dialog[open]");
}
async function closeCart() {
  await page
    .locator(".shopping-dialog[open]")
    .getByRole("button", { name: "Đóng", exact: true })
    .click();
}
try {
  await run(
    "A: variants synchronize identity, price, stock, diagrams, documents, contents, accessories and cart",
    async () => {
      await open("board");
      assert.match(await page.getByTestId("product-sku").textContent(), /N8/);
      const first = await page.getByTestId("product-sku").textContent();
      await quantity().fill("10");
      await page.getByRole("radio", { name: "N16R8", exact: false }).check();
      assert.notEqual(
        await page.getByTestId("product-sku").textContent(),
        first,
      );
      assert.match(await page.getByTestId("unit-price").textContent(), /239/);
      assert.ok(await add().isDisabled());
      assert.equal(
        await quantity().inputValue(),
        "10",
        "Invalid quantity preserved for correction",
      );
      await quantity().fill("2");
      assert.ok(await add().isEnabled());
      assert.match(await page.locator("#thong-so").textContent(), /16 MB/);
      assert.match(await page.locator("#dong-goi").textContent(), /N16R8/);
      assert.match(await page.locator("#tai-lieu").textContent(), /N16R8/);
      assert.equal(await page.locator(".pdp-bundle__item").count(), 3);
      assert.match(
        await page.locator("#so-do img").getAttribute("src"),
        /n16r8/,
      );
      assert.ok(
        await page
          .getByRole("radio", { name: "N4 — Flash 4 MB", exact: true })
          .isDisabled(),
      );
      await add().click();
      assert.equal(await page.locator(".shopping-dialog[open]").count(), 0);
      assert.match(
        await page.getByRole("status").filter({ hasText: "Đã thêm" }).textContent(),
        /Đã thêm/,
      );
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        "2",
      );
      const dialog = await cart();
      assert.match(await dialog.textContent(), /N16R8/);
      assert.match(await dialog.textContent(), /Số lượng: 2/);
      await closeCart();
    },
  );
  await run(
    "B: multidimensional selection, min/step validation, quantity tiers and cumulative cart pricing",
    async () => {
      await open("resistor");
      assert.ok(await add().isDisabled());
      await chooseResistor();
      for (const [amount, price] of [
        [10, "450"],
        [100, "350"],
        [1000, "250"],
      ]) {
        await quantity().fill(String(amount));
        assert.match(
          await page.getByTestId("unit-price").textContent(),
          new RegExp(price),
        );
        assert.equal(
          await page.locator(".pdp-tier-prices tr[aria-current=true]").count(),
          1,
        );
      }
      await quantity().fill("15");
      assert.ok(await add().isDisabled());
      assert.match(
        await page.locator(".quantity-control__error").first().textContent(),
        /bội số 10/,
      );
      await quantity().fill("50");
      await add().click();
      await add().click();
      const dialog = await cart();
      assert.match(await dialog.textContent(), /Số lượng: 100/);
      assert.match(await dialog.textContent(), /35\.000/);
      await closeCart();
      await page.getByRole("radio", { name: "1kΩ", exact: true }).check();
      assert.ok(
        await page
          .getByRole("radio", { name: "1/2W", exact: true })
          .isDisabled(),
      );
    },
  );
  await run(
    "C: product tabs, enlarged diagrams, keyboard zoom and restored focus",
    async () => {
      await open("board");
      const tabs = page.getByRole("tablist", { name: "Nội dung sản phẩm" });
      const overview = tabs.getByRole("tab", { name: "Tổng quan" });
      const guide = tabs.getByRole("tab", { name: "Hướng dẫn mua hàng" });
      const diagrams = tabs.getByRole("tab", { name: "Sơ đồ kết nối" });
      assert.equal(await tabs.getByRole("tab", { name: "Thông số kỹ thuật" }).count(), 0);
      assert.equal(await overview.getAttribute("aria-selected"), "true");
      await guide.scrollIntoViewIfNeeded();
      const scrollY = await page.evaluate(() => window.scrollY);
      const url = page.url();
      await guide.click();
      assert.equal(await guide.getAttribute("aria-selected"), "true");
      assert.equal(await page.evaluate(() => window.scrollY), scrollY);
      assert.equal(page.url(), url);
      assert.equal(await page.getByRole("tabpanel").count(), 1);
      assert.equal(await page.getByRole("tabpanel").getByRole("link").count(), 3);
      assert.ok(await page.getByRole("heading", { name: "LƯU Ý KHI ĐẶT HÀNG" }).isVisible());
      assert.equal(await page.locator("#thong-so").isVisible(), false);
      await guide.press("ArrowRight");
      assert.equal(await diagrams.getAttribute("aria-selected"), "true");
      const trigger = page.locator("#so-do button").first();
      await trigger.click();
      const viewer = page.getByRole("dialog", { name: "Xem ảnh sản phẩm" });
      await viewer.waitFor();
      await viewer
        .getByRole("button", { name: "Phóng to", exact: true })
        .click();
      assert.match(await viewer.textContent(), /150%/);
      await viewer
        .getByRole("button", { name: "Thu nhỏ", exact: true })
        .click();
      await page.keyboard.press("Tab");
      assert.ok(
        await viewer.evaluate((element) =>
          element.contains(document.activeElement),
        ),
        "Focus remains inside modal",
      );
      await audit("Enlarged diagram");
      await page.keyboard.press("Escape");
      await viewer.waitFor({ state: "hidden" });
      await page.waitForFunction(
        () =>
          document.querySelector("#so-do button") === document.activeElement,
      );
      await page.locator(".pdp-gallery__main").click();
      await viewer.waitFor();
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() =>
        document.querySelector(".pdp-viewer")?.textContent.includes("2 / 2"),
      );
      await page.keyboard.press("Escape");
      await tabs.getByRole("tab", { name: "Tài liệu" }).click();
      assert.ok(await page.getByRole("tabpanel", { name: "Tài liệu" }).isVisible());
    },
  );
  await run(
    "D: bundle selections update totals and add exact selected variants and quantities",
    async () => {
      await open("board");
      const bundle = page.locator(".pdp-bundle");
      const before = await bundle
        .locator(".pdp-bundle__summary > strong")
        .textContent();
      await bundle.getByRole("checkbox").nth(1).uncheck();
      assert.notEqual(
        await bundle.locator(".pdp-bundle__summary > strong").textContent(),
        before,
      );
      await bundle.getByRole("checkbox").nth(1).check();
      await bundle
        .getByRole("spinbutton", { name: "Số lượng phụ kiện 1", exact: true })
        .fill("20");
      await bundle.getByRole("checkbox").first().uncheck();
      assert.match(
        await bundle.locator(".pdp-bundle__summary").textContent(),
        /Không bao gồm sản phẩm đang xem/,
      );
      await bundle
        .getByRole("button", { name: "Thêm tất cả vào giỏ", exact: true })
        .click();
      const dialog = await cart();
      assert.match(await dialog.textContent(), /Số lượng: 20/);
      await closeCart();
    },
  );
  await run(
    "E/F: optional sections, unavailable products and live resources",
    async () => {
      await open("resistor");
      await chooseResistor();
      assert.equal(
        await page.locator("#so-do, #huong-dan, #tai-lieu").count(),
        0,
      );
      await open("tool");
      assert.equal(await page.locator("#so-do, .pdp-code").count(), 0);
      await open("unavailable");
      assert.ok(await add().isDisabled());
      assert.equal(await page.locator("#thong-so").count(), 1);
      assert.ok(
        await page
          .getByRole("heading", { name: "Sản phẩm tương tự" })
          .isVisible(),
      );
      await open("board");
      for (const href of await page
        .locator("#tai-lieu a")
        .evaluateAll((elements) => elements.map((element) => element.href)))
        assert.equal((await page.request.get(href)).status(), 200);
      assert.equal(
        await page.locator("script[type='application/ld+json']").count(),
        0,
      );
      assert.equal(
        (
          await page.request.get(base + "/products/esp32/does-not-exist")
        ).status(),
        404,
      );
    },
  );
  await run(
    "H: Buy Now uses temporary checkout and preserves the unrelated shared cart",
    async () => {
      await open("sensor");
      await page.locator(".pdp-bundle").getByRole("checkbox").first().uncheck();
      await page
        .locator(".pdp-bundle")
        .getByRole("button", { name: "Thêm tất cả vào giỏ", exact: true })
        .click();
      const before = await page
        .locator("#gio-hang .header-action__count")
        .textContent();
      await quantity().fill("3");
      await page
        .locator(".pdp-purchase-actions")
        .getByRole("button", { name: "Mua ngay", exact: true })
        .click();
      await page.waitForURL("**/checkout");
      assert.match(await page.locator("main").textContent(), /DHT11/);
      assert.match(await page.locator("main").textContent(), /Số lượng: 3/);
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        before,
      );
      assert.match(await page.locator("main").textContent(), /147\.000/);
    },
  );
  await run(
    "Shared catalog and PDP cart survive navigation and product cards link to canonical details",
    async () => {
      await open("board");
      await add().click();
      const before = await page
        .locator("#gio-hang .header-action__count")
        .textContent();
      assert.equal(before, "1");
      await page
        .getByRole("navigation", { name: "Đường dẫn" })
        .getByRole("link", { name: "ESP32", exact: true })
        .click();
      await page.locator(".catalog-toolbar").waitFor();
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        before,
      );
      await page
        .locator(
          '[data-product-id="demo-esp32-s3-wroom"] .product-card__title-link',
        )
        .click();
      await page.locator(".pdp-overview").waitFor();
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        before,
      );
    },
  );
  await run(
    "G + responsive: five scenarios at all seven required widths; screenshots, accessibility and sticky controls",
    async () => {
      for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const name of Object.keys(scenarios)) {
          await open(name);
          if (name === "resistor") await chooseResistor();
          assert.equal(await page.locator("h1").count(), 1);
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
            `${name} ${width} horizontal overflow`,
          );
          assert.ok(await page.locator(".pdp-purchase-actions").isVisible());
          if ([1440, 390].includes(width)) {
            await audit(`${name} ${width}`);
            await page.screenshot({
              path: resolve(directory, `${name}-${width}.png`),
              fullPage: true,
            });
          } else if (name === "board")
            await page.screenshot({
              path: resolve(directory, `board-${width}.png`),
              fullPage: true,
            });
        }
        if (width < 1024) {
          await open("board");
          await page.locator("#thong-so").scrollIntoViewIfNeeded();
          await page.locator(".pdp-mobile-purchase").waitFor();
          assert.equal(
            await page.locator(".pdp-mobile-purchase").isVisible(),
            true,
          );
          await page.screenshot({
            path: resolve(directory, `sticky-${width}.png`),
          });
          await audit(`Sticky purchase bar ${width}`);
          await page.getByRole("tab", { name: "Sơ đồ kết nối" }).click();
          await page.locator("#so-do button").first().click();
          const viewer = page.getByRole("dialog", { name: "Xem ảnh sản phẩm" });
          await viewer.waitFor();
          assert.equal(
            await page.locator(".pdp-mobile-purchase").isVisible(),
            false,
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          await page.screenshot({
            path: resolve(directory, `viewer-${width}.png`),
          });
          await page.keyboard.press("Escape");
        }
      }
    },
  );
  await run(
    "Touch device: gallery swipe, viewer swipe, variant/quantity synchronization and safe sticky actions",
    async () => {
      const mobileContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: "reduce",
      });
      await mobileContext.addInitScript(dismissWelcome);
      const mobile = await mobileContext.newPage();
      mobile.on("pageerror", (error) => errors.push(error.message));
      await mobile.goto(base + scenarios.board, { waitUntil: "networkidle" });
      const gallery = mobile.locator(".pdp-gallery__main");
      const cdp = await mobileContext.newCDPSession(mobile);
      async function swipe(locator, rightward = false) {
        const rect = await locator.boundingBox();
        assert.ok(rect);
        const y = rect.y + Math.min(rect.height / 2, 200);
        const left = rect.x + 55;
        const right = rect.x + rect.width - 55;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: rightward ? left : right, y }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: rightward ? right : left, y }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      await swipe(gallery);
      await mobile.waitForFunction(() => document.querySelectorAll(".pdp-gallery__thumbnails button")[1].getAttribute("aria-pressed") === "true");
      await gallery.tap();
      const viewer = mobile.getByRole("dialog", { name: "Xem ảnh sản phẩm" });
      await viewer.waitFor();
      const canvas = viewer.locator(".pdp-viewer__canvas");
      await swipe(canvas, true);
      await mobile.waitForFunction(() =>
        document.querySelector(".pdp-viewer")?.textContent.includes("1 / 2"),
      );
      await viewer
        .getByRole("button", { name: "Đóng xem ảnh sản phẩm", exact: true })
        .tap();
      await mobile.waitForFunction(
        () =>
          document.querySelector(".pdp-gallery__main") ===
          document.activeElement,
      );
      await mobile.getByRole("radio", { name: "N16R8", exact: false }).check();
      await mobile
        .locator(".pdp-purchase")
        .getByRole("spinbutton", { name: "Số lượng", exact: true })
        .fill("2");
      await mobile.locator("h1").tap();
      await mobile.locator("#thong-so").scrollIntoViewIfNeeded();
      await mobile.locator(".pdp-mobile-purchase").waitFor();
      assert.match(
        await mobile.locator(".pdp-mobile-purchase").textContent(),
        /239/,
      );
      assert.match(
        await mobile.locator(".pdp-mobile-purchase").textContent(),
        /N16R8/,
      );
      await mobile
        .locator(".pdp-mobile-purchase")
        .getByRole("button", { name: "Thêm vào giỏ", exact: true })
        .tap();
      assert.equal(
        await mobile.locator("#gio-hang .header-action__count").textContent(),
        "2",
      );
      assert.equal(await mobile.locator(".shopping-dialog[open]").count(), 0);
      await mobile.screenshot({
        path: resolve(directory, "touch-device-390.png"),
      });
      await mobileContext.close();
    },
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(backendRequests, []);
  console.log(
    JSON.stringify({
      checks: checks.length,
      layouts: 35,
      accessibilityScans: accessibility.length,
      uncaughtErrors: errors.length,
      backendRequests: backendRequests.length,
    }),
  );
} catch (error) {
  checks.push({ name: "Failure", status: "FAIL", error: error.stack });
  await page
    .screenshot({ path: resolve(directory, "failure.png"), fullPage: true })
    .catch(() => {});
  throw error;
} finally {
  writeFileSync(
    resolve(directory, "validation.json"),
    JSON.stringify(
      { checks, errors, backendRequests, accessibility },
      null,
      2,
    ) + "\n",
  );
  await browser.close();
}
