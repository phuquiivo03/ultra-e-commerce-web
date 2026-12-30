import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadLocalTypeScript } from "../tests/load-typescript.mjs";
const toolRoot =
  process.env.VALIDATION_TOOLS_DIR ?? "/tmp/machmo-validation/node_modules";
const toolRequire = createRequire(resolve(toolRoot, "validation.cjs"));
const { chromium } = toolRequire("playwright");
const AxeBuilder = toolRequire("@axe-core/playwright").default;
const base = process.env.CATALOG_BASE_URL ?? "http://127.0.0.1:3108";
const { mockCatalogProducts: fixtures } = loadLocalTypeScript(
  "src/data/catalog/mock-products.ts",
);
const logic = loadLocalTypeScript("src/lib/catalog.ts");
const arduino = logic.productsInCategory(fixtures, "arduino");
const artifacts = resolve("artifacts/catalog");
mkdirSync(artifacts, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? {
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      }
    : {}),
});
const checks = [],
  errors = [],
  apiRequests = [],
  accessibility = [];
let currentPage;
function track(page) {
  currentPage = page;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/supabase|\/api\//i.test(request.url()))
      apiRequests.push(request.url());
  });
}
async function run(name, callback) {
  await callback();
  checks.push({ name, status: "PASS" });
  console.log("PASS", name);
}
async function total(page, expected) {
  await page.waitForFunction(
    (value) =>
      Number(
        document.querySelector(".catalog-toolbar__title strong")?.textContent,
      ) === value,
    expected,
  );
}
async function openPage(page, path = "/products/arduino") {
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.locator(".catalog-toolbar").waitFor();
}
async function axe(page, name) {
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
  accessibility.push({ name, violations });
  assert.deepEqual(violations, [], name);
}
const sidebar = (page) => page.locator(".catalog-desktop-filters");
const applyFilters = (page) =>
  sidebar(page).getByRole("button", { name: "Lọc", exact: true }).click();
const brand = (container, value) =>
  container
    .getByRole("group", { name: "Thương hiệu", exact: true })
    .getByRole("checkbox", { name: new RegExp("^" + value) });
const item = (page, slug) => page.locator(`[data-product-id="demo-${slug}"]`);
const openShoppingDialog = (page) => page.locator(".shopping-dialog[open]");
async function closeShopping(page) {
  await openShoppingDialog(page)
    .getByRole("button", { name: "Tiếp tục khám phá" })
    .click();
  await page.locator(".shopping-dialog[open]").waitFor({ state: "hidden" });
}
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  track(page);
  await run("Arduino route, shared layout and 24-item first page", async () => {
    await openPage(page);
    await total(page, 28);
    assert.equal(await page.locator(".catalog-product-item").count(), 24);
    assert.equal(await page.locator("header.site-header").count(), 1);
    assert.equal(await page.locator("footer.site-footer").count(), 1);
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(
      await page
        .getByRole("link", { name: "Sản phẩm", exact: true })
        .getAttribute("aria-current"),
      "page",
    );
    await axe(page, "Desktop Arduino");
  });
  await run(
    "Filters wait for apply; brands use OR and stock/technical filters use AND",
    async () => {
      const before = page.url();
      await brand(sidebar(page), "Arduino").check();
      await brand(sidebar(page), "MakerEdu").check();
      await total(page, 28);
      assert.equal(page.url(), before);
      await applyFilters(page);
      await total(page, 14);
      await sidebar(page)
        .getByRole("checkbox", { name: /Chỉ hiển thị/ })
        .check();
      await total(page, 14);
      assert.ok(!new URL(page.url()).searchParams.has("stock"));
      await applyFilters(page);
      await total(
        page,
        logic.filterCatalogProducts(arduino, {
          ...logic.emptyCatalogFilters(),
          inStock: true,
          selected: { brand: ["Arduino", "MakerEdu"] },
        }).length,
      );
      await page
        .getByRole("button", { name: "Bỏ lọc MakerEdu", exact: true })
        .click();
      await total(page, 9);
      await page
        .getByRole("button", { name: "Xóa tất cả bộ lọc", exact: true })
        .click();
      await total(page, 28);
      const group = sidebar(page).getByRole("group", {
        name: "Vi điều khiển",
        exact: true,
      });
      await group
        .locator("..")
        .getByRole("button", { name: /Xem thêm/ })
        .click();
      await group.getByRole("checkbox", { name: /^RA4M1/ }).check();
      await total(page, 28);
      await applyFilters(page);
      await total(page, 2);
      assert.match(page.url(), /mcu=RA4M1/);
      await page
        .getByRole("button", { name: "Bỏ lọc RA4M1", exact: true })
        .click();
      await total(page, 28);
    },
  );
  await run(
    "Custom price validation, price chips and OR price presets",
    async () => {
      const min = sidebar(page).getByLabel("Từ (₫)", { exact: true }),
        max = sidebar(page).getByLabel("Đến (₫)", { exact: true });
      await min.fill("500000");
      await max.fill("100000");
      assert.ok(
        await sidebar(page)
          .getByRole("button", { name: "Lọc", exact: true })
          .isDisabled(),
      );
      assert.ok(await sidebar(page).getByRole("alert").isVisible());
      assert.ok(!new URL(page.url()).searchParams.has("min"));
      await max.fill("1000000");
      await total(page, 28);
      await applyFilters(page);
      await total(page, 7);
      await page.getByRole("button", { name: /^Bỏ lọc 500/ }).click();
      await total(page, 28);
      assert.equal(await min.inputValue(), "");
      const group = sidebar(page).getByRole("group", {
        name: "Khoảng giá",
        exact: true,
      });
      await group.getByRole("checkbox", { name: /^Dưới 100/ }).check();
      await total(page, 28);
      await applyFilters(page);
      await total(page, 7);
      await group.getByRole("checkbox", { name: /^100.000/ }).check();
      await total(page, 7);
      await applyFilters(page);
      await total(page, 14);
      await page
        .getByRole("button", { name: "Xóa tất cả bộ lọc", exact: true })
        .click();
      await total(page, 28);
      await sidebar(page)
        .locator("summary")
        .filter({ hasText: "Khoảng giá" })
        .click();
      assert.ok(!(await min.isVisible()));
      await sidebar(page)
        .locator("summary")
        .filter({ hasText: "Khoảng giá" })
        .click();
      assert.ok(await min.isVisible());
    },
  );
  await run("Pagination, view preservation and sort reset", async () => {
    await page.getByRole("button", { name: "Trang sau", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".catalog-product-item").length === 4,
    );
    assert.equal(new URL(page.url()).searchParams.get("page"), "2");
    await page
      .getByRole("button", { name: "Dạng danh sách", exact: true })
      .click();
    await page.locator(".catalog-product-list").waitFor();
    assert.equal(new URL(page.url()).searchParams.get("page"), "2");
    assert.ok(
      await page.locator(".catalog-technical-columns").first().isVisible(),
    );
    await page.locator(".catalog-sort select").selectOption("price_asc");
    await page.waitForFunction(
      () => document.querySelectorAll(".catalog-product-item").length === 24,
    );
    assert.equal(new URL(page.url()).searchParams.get("page"), null);
    assert.equal(
      await page
        .locator(".catalog-product-item")
        .first()
        .getAttribute("data-product-id"),
      "demo-breadboard-400",
    );
    await page.getByRole("button", { name: "Dạng lưới", exact: true }).click();
    assert.equal(new URL(page.url()).searchParams.get("sort"), "price_asc");
  });
  await run(
    "Child categories switch technical filters and reset page",
    async () => {
      await page
        .getByRole("button", { name: /^Mạch Arduino chính hãng/ })
        .click();
      await total(page, 10);
      await page.getByRole("button", { name: /^Phụ kiện Arduino/ }).click();
      await total(page, 4);
      assert.equal(
        await sidebar(page)
          .getByRole("group", { name: "Vi điều khiển", exact: true })
          .count(),
        0,
      );
      assert.ok(
        await sidebar(page)
          .getByRole("group", { name: "Giao tiếp", exact: true })
          .isVisible(),
      );
      await page.getByRole("button", { name: /^Tất cả Arduino/ }).click();
      await total(page, 28);
    },
  );
  await run("Empty state, query chips and reset", async () => {
    const search = page.getByRole("search", {
      name: "Tìm trong danh mục",
      exact: true,
    });
    await search.getByRole("searchbox").fill("no-matching-component-000");
    await search.getByRole("button", { name: "Tìm", exact: true }).click();
    await total(page, 0);
    assert.ok(
      await page
        .getByRole("heading", { name: "Không tìm thấy sản phẩm phù hợp." })
        .isVisible(),
    );
    await page.getByRole("button", { name: "Xóa bộ lọc", exact: true }).click();
    await total(page, 28);
  });
  await run(
    "URL reload, Back/Forward, normalization and all six sorts",
    async () => {
      await openPage(
        page,
        "/products/arduino?brand=Arduino&logic=5V&stock=1&sort=price_desc&view=list",
      );
      const ids = await page
        .locator(".catalog-product-item")
        .evaluateAll((elements) =>
          elements.map((element) => element.dataset.productId),
        );
      await page.reload({ waitUntil: "networkidle" });
      assert.deepEqual(
        await page
          .locator(".catalog-product-item")
          .evaluateAll((elements) =>
            elements.map((element) => element.dataset.productId),
          ),
        ids,
      );
      await page.locator(".catalog-sort select").selectOption("price_asc");
      await page.waitForURL(/sort=price_asc/);
      await page.goBack();
      await page.waitForFunction(
        () => new URL(location.href).searchParams.get("sort") === "price_desc",
      );
      assert.equal(
        await page.locator(".catalog-sort select").inputValue(),
        "price_desc",
      );
      await page.goForward();
      await page.waitForFunction(
        () => new URL(location.href).searchParams.get("sort") === "price_asc",
      );
      for (const mode of [
        "relevance",
        "newest",
        "popular",
        "price_asc",
        "price_desc",
        "name_asc",
      ]) {
        await openPage(
          page,
          "/products/arduino" + (mode === "relevance" ? "" : `?sort=${mode}`),
        );
        assert.deepEqual(
          await page
            .locator(".catalog-product-item")
            .evaluateAll((elements) =>
              elements.map((element) => element.dataset.productId),
            ),
          logic
            .sortCatalogProducts(arduino, mode)
            .slice(0, 24)
            .map((product) => product.id),
        );
      }
      await openPage(
        page,
        "/products/arduino?brand=Invalid&min=500&max=100&sort=wrong&page=-1&view=table&foo=bar",
      );
      await page.waitForFunction(() => location.search === "");
      await total(page, 28);
    },
  );
  await run(
    "Mock wishlist and quantity cart stay separate from header cart",
    async () => {
      await item(page, "uno-r4-wifi")
        .locator(".product-card__favorite")
        .click();
      await page
        .getByRole("button", { name: "Yêu thích (1)", exact: true })
        .click();
      assert.equal(
        await openShoppingDialog(page)
          .locator(".shopping-dialog__items li")
          .count(),
        1,
      );
      await closeShopping(page);
      await item(page, "uno-r4-wifi").locator(".product-card__add").click();
      const dialog = openShoppingDialog(page);
      await dialog
        .getByRole("spinbutton", { name: "Số lượng", exact: true })
        .fill("3");
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        "0",
      );
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ", exact: true })
        .click();
      await dialog
        .getByRole("heading", { name: "Giỏ hàng của bạn", exact: true })
        .waitFor();
      assert.match(
        await dialog.locator(".shopping-dialog__items").textContent(),
        /Số lượng: 3/,
      );
      await closeShopping(page);
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        "0",
      );
    },
  );
  await run(
    "Comparison limits four and rejects incompatible technical groups",
    async () => {
      for (const slug of [
        "uno-r4-wifi",
        "uno-r4-minima",
        "uno-r3",
        "mega-2560",
      ])
        await item(page, slug)
          .getByRole("button", { name: /^So sánh / })
          .click();
      assert.ok(
        await item(page, "nano")
          .getByRole("button", { name: /^So sánh / })
          .isDisabled(),
      );
      assert.ok(
        await item(page, "grove-base-shield")
          .getByRole("button", { name: /^So sánh / })
          .isDisabled(),
      );
      const bar = page.getByRole("region", {
        name: "Sản phẩm đã chọn để so sánh",
        exact: true,
      });
      await bar.getByRole("button", { name: "So sánh", exact: true }).click();
      const dialog = page.getByRole("dialog", {
        name: "So sánh sản phẩm",
        exact: true,
      });
      await dialog.waitFor();
      assert.equal(await dialog.locator("thead th").count(), 5);
      assert.ok((await dialog.locator(".is-different").count()) > 0);
      await axe(page, "Comparison desktop");
      await page.screenshot({
        path: resolve(artifacts, "comparison-1440.png"),
      });
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await bar
        .getByRole("button", { name: "Xóa tất cả", exact: true })
        .click();
      await bar.waitFor({ state: "hidden" });
    },
  );
  await run(
    "Variant selection precedes quantity and uses the chosen price",
    async () => {
      await item(page, "pro-mini")
        .getByRole("button", { name: /^Chọn phiên bản:/ })
        .click();
      const picker = page.getByRole("dialog", {
        name: "Chọn phiên bản",
        exact: true,
      });
      await picker.getByRole("radio", { name: /5V \/ 16MHz/ }).check();
      await page.screenshot({ path: resolve(artifacts, "variant-1440.png") });
      await picker
        .getByRole("button", { name: "Tiếp tục chọn số lượng", exact: true })
        .click();
      const dialog = openShoppingDialog(page);
      await dialog
        .getByRole("spinbutton", { name: "Số lượng", exact: true })
        .fill("2");
      assert.match(await dialog.textContent(), /5V \/ 16MHz/);
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ", exact: true })
        .click();
      await dialog
        .getByRole("heading", { name: "Giỏ hàng của bạn", exact: true })
        .waitFor();
      assert.equal(
        Number(
          (
            await dialog.locator(".shopping-dialog__total strong").textContent()
          ).replace(/\D/g, ""),
        ),
        3289000,
      );
      await closeShopping(page);
    },
  );
  await run(
    "Category-specific ESP32/sensor/power routes and unknown-route 404",
    async () => {
      for (const [slug, expected, group] of [
        ["esp32", 8, "Vi điều khiển"],
        ["sensors", 8, "Đại lượng đo"],
        ["power", 4, "Loại nguồn"],
      ]) {
        await openPage(page, "/products/" + slug);
        await total(page, expected);
        assert.ok(
          await sidebar(page)
            .getByRole("group", { name: group, exact: true })
            .isVisible(),
        );
      }
      const response = await page.goto(base + "/products/not-a-category");
      assert.equal(response.status(), 404);
    },
  );
  for (const width of [390, 360]) {
    const mobileContext = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: true,
      hasTouch: true,
    });
    const mobile = await mobileContext.newPage();
    track(mobile);
    await run(
      `Mobile ${width}: draft filters, discard, apply and price validation`,
      async () => {
        await openPage(mobile);
        const before = mobile.url();
        await mobile
          .getByRole("button", { name: "Bộ lọc", exact: true })
          .click();
        let drawer = mobile.getByRole("dialog", {
          name: "Lọc sản phẩm",
          exact: true,
        });
        await drawer.getByRole("checkbox", { name: /Chỉ hiển thị/ }).check();
        await brand(drawer, "Arduino").check();
        assert.equal(mobile.url(), before);
        await mobile.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        await total(mobile, 28);
        assert.ok(
          await mobile
            .getByRole("button", { name: "Bộ lọc", exact: true })
            .evaluate((element) => element === document.activeElement),
          "Escape restores filter trigger focus",
        );
        await mobile
          .getByRole("button", { name: "Bộ lọc", exact: true })
          .click();
        drawer = mobile.getByRole("dialog", {
          name: "Lọc sản phẩm",
          exact: true,
        });
        assert.ok(
          !(await drawer
            .getByRole("checkbox", { name: /Chỉ hiển thị/ })
            .isChecked()),
        );
        await drawer.getByRole("checkbox", { name: /Chỉ hiển thị/ }).check();
        await brand(drawer, "Arduino").check();
        await axe(mobile, `Filter drawer ${width}`);
        await drawer
          .getByRole("button", { name: "Áp dụng (9)", exact: true })
          .click();
        await drawer.waitFor({ state: "hidden" });
        await total(mobile, 9);
        await mobile
          .getByRole("button", { name: "Bỏ lọc Còn hàng", exact: true })
          .click();
        await total(mobile, 11);
        await mobile
          .getByRole("button", { name: "Xóa tất cả bộ lọc", exact: true })
          .click();
        await total(mobile, 28);
        await mobile
          .getByRole("button", { name: "Bộ lọc", exact: true })
          .click();
        drawer = mobile.getByRole("dialog", {
          name: "Lọc sản phẩm",
          exact: true,
        });
        await drawer.getByLabel("Từ (₫)", { exact: true }).fill("500000");
        await drawer.getByLabel("Đến (₫)", { exact: true }).fill("100000");
        assert.ok(
          await drawer
            .getByRole("button", { name: /^Áp dụng \(/ })
            .isDisabled(),
        );
        await drawer.getByLabel("Từ (₫)", { exact: true }).fill("100000");
        await drawer.getByLabel("Đến (₫)", { exact: true }).fill("300000");
        await drawer
          .getByRole("button", { name: "Áp dụng (7)", exact: true })
          .click();
        await total(mobile, 7);
        assert.equal(new URL(mobile.url()).searchParams.get("min"), "100000");
        await mobile.reload({ waitUntil: "networkidle" });
        await total(mobile, 7);
      },
    );
    await run(
      `Mobile ${width}: comparison dialog and grid/list layouts`,
      async () => {
        await openPage(mobile);
        await item(mobile, "uno-r4-wifi")
          .getByRole("button", { name: /^So sánh / })
          .click();
        await item(mobile, "uno-r4-minima")
          .getByRole("button", { name: /^So sánh / })
          .click();
        await mobile
          .getByRole("region", {
            name: "Sản phẩm đã chọn để so sánh",
            exact: true,
          })
          .getByRole("button", { name: "So sánh", exact: true })
          .click();
        const dialog = mobile.getByRole("dialog", {
          name: "So sánh sản phẩm",
          exact: true,
        });
        await dialog.waitFor();
        assert.equal(
          await mobile.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await axe(mobile, `Comparison ${width}`);
        await mobile.screenshot({
          path: resolve(artifacts, `comparison-${width}.png`),
        });
        await mobile.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await mobile
          .getByRole("button", { name: "Dạng danh sách", exact: true })
          .click();
        await mobile.locator(".catalog-product-list").waitFor();
        assert.equal(
          await mobile.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      },
    );
    await mobileContext.close();
  }
  await run(
    "Homepage cart survives navigation while the demo cart stays isolated",
    async () => {
      const isolated = await context.newPage();
      track(isolated);
      await isolated.goto(base + "/", { waitUntil: "networkidle" });
      await isolated
        .locator("#san-pham-moi .product-card__add")
        .first()
        .click();
      let dialog = openShoppingDialog(isolated);
      await dialog
        .getByRole("spinbutton", { name: "Số lượng", exact: true })
        .fill("2");
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ", exact: true })
        .click();
      await closeShopping(isolated);
      await isolated
        .getByRole("link", { name: "Sản phẩm", exact: true })
        .click();
      await isolated.locator(".catalog-toolbar").waitFor();
      assert.equal(
        await isolated.locator("#gio-hang .header-action__count").textContent(),
        "2",
      );
      assert.ok(
        await isolated
          .getByRole("button", { name: "Giỏ demo 0 sản phẩm", exact: true })
          .isVisible(),
      );
      await isolated
        .locator(".catalog-product-item .product-card__add")
        .first()
        .click();
      dialog = openShoppingDialog(isolated);
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ", exact: true })
        .click();
      await closeShopping(isolated);
      assert.equal(
        await isolated.locator("#gio-hang .header-action__count").textContent(),
        "2",
      );
      await isolated.close();
    },
  );
  await run("Shared header search reaches the new catalogue", async () => {
    await openPage(page);
    await page.locator("#site-search").fill("RA4M1");
    await page.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
    await page.waitForURL(/\/products\?q=RA4M1/);
    await total(page, 2);

    const query = "linh kiện & mã không tồn tại";
    await page.locator("#site-search").fill(query);
    await page.locator("#site-search").press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === query);
    await total(page, 0);
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(apiRequests, []);
  console.log(
    JSON.stringify({
      checks: checks.length,
      uncaughtErrors: errors.length,
      backendRequests: apiRequests.length,
    }),
  );
} catch (error) {
  if (currentPage && !currentPage.isClosed())
    await currentPage
      .screenshot({ path: resolve(artifacts, "failure.png") })
      .catch(() => {});
  checks.push({ name: "Failure", status: "FAIL", error: error.stack });
  throw error;
} finally {
  writeFileSync(
    resolve(artifacts, "interactions.json"),
    JSON.stringify({ checks, errors, apiRequests }, null, 2) + "\n",
  );
  writeFileSync(
    resolve(artifacts, "accessibility.json"),
    JSON.stringify(accessibility, null, 2) + "\n",
  );
  await browser.close();
}
