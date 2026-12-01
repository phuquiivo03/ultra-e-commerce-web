import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const toolRoot =
  process.env.VALIDATION_TOOLS_DIR ?? "/tmp/machmo-validation/node_modules";
const { chromium } = createRequire(resolve(toolRoot, "validation.cjs"))(
  "playwright",
);
const base = process.env.CATALOG_BASE_URL ?? "http://127.0.0.1:3108";
const output = resolve("artifacts/catalog");
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? {
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      }
    : {}),
});
const results = [];
try {
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: width < 768,
      hasTouch: width < 768,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/products/arduino", { waitUntil: "networkidle" });
    await page.locator(".catalog-product-item").first().waitFor();
    await page.evaluate(() =>
      document.querySelectorAll("img").forEach((image) => {
        image.loading = "eager";
      }),
    );
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete),
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(output, `arduino-${width}.png`) });
    const metrics = await page.evaluate(() => {
      const grid = document.querySelector(".catalog-product-grid");
      return {
        width: innerWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        cards: grid.children.length,
        firstCardTop: Math.round(
          grid.firstElementChild.getBoundingClientRect().top,
        ),
        bannerHeight: Math.round(
          document
            .querySelector(".collection-banner--category")
            .getBoundingClientRect().height,
        ),
        headerCount: document.querySelectorAll("header.site-header").length,
        footerCount: document.querySelectorAll("footer.site-footer").length,
        sidebar: getComputedStyle(
          document.querySelector(".catalog-desktop-filters"),
        ).display,
        imagesBroken: [...document.images].filter(
          (image) => image.complete && image.naturalWidth === 0,
        ).length,
        clippedControls: [
          ...document.querySelectorAll(
            ".catalog-product-item .product-card__controls button",
          ),
        ].filter((button) => {
          const card = button.closest(".product-card").getBoundingClientRect();
          const rect = button.getBoundingClientRect();
          return rect.left < card.left - 1 || rect.right > card.right + 1;
        }).length,
      };
    });
    assert.equal(metrics.overflow, false);
    assert.equal(metrics.cards, 24);
    assert.equal(metrics.imagesBroken, 0);
    assert.equal(metrics.clippedControls, 0);
    assert.equal(metrics.headerCount, 1);
    assert.equal(metrics.footerCount, 1);
    if ([1440, 390].includes(width)) {
      await page.locator(".catalog-results").scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(output, `products-${width}.png`) });
    }
    await page
      .getByRole("button", { name: "Dạng danh sách", exact: true })
      .click();
    await page.locator(".catalog-product-list").waitFor();
    metrics.listOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(metrics.listOverflow, false);
    if ([1440, 390].includes(width))
      await page.screenshot({ path: resolve(output, `list-${width}.png`) });
    if (width === 390) {
      await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
      const drawer = page.getByRole("dialog", {
        name: "Lọc sản phẩm",
        exact: true,
      });
      await drawer.waitFor();
      await page.screenshot({ path: resolve(output, "mobile-filter-390.png") });
      await page.keyboard.press("Escape");
    }
    if (width === 1440) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      metrics.reducedMotion = true;
    }
    assert.deepEqual(errors, []);
    results.push({ ...metrics, errors, status: "PASS" });
    await context.close();
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  writeFileSync(
    resolve(output, "responsive.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  await browser.close();
}
