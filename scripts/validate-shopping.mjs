import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const requireTools = createRequire(
  resolve(
    process.env.VALIDATION_TOOLS_DIR ?? "/tmp/machmo-validation/node_modules",
    "validation.cjs",
  ),
);
const { chromium } = requireTools("playwright");
const AxeBuilder = requireTools("@axe-core/playwright").default;
const base = process.env.SHOPPING_BASE_URL ?? "http://localhost:3000";
const directory = resolve("artifacts/shopping");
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
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
});
await context.addInitScript(() => {
  sessionStorage.setItem("volt.grand-opening.dismissed.v1", "1");
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const checks = [],
  errors = [],
  requests = [],
  accessibility = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error" && /hydration|didn't match|server rendered/i.test(message.text())) errors.push(message.text());
});
page.on("request", (request) => {
  if (/supabase|\/api\//i.test(request.url())) requests.push(request.url());
});
async function run(name, callback) {
  await callback();
  checks.push({ name, status: "PASS" });
  console.log("PASS", name);
}
async function open(path) {
  await page.goto(base + path, { waitUntil: "networkidle" });
}
async function reset() {
  await open("/cart");
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
}
const card = (id) => page.locator(`[data-product-id="${id}"]`);
async function quickAdd(id, query) {
  await open(`/products?q=${encodeURIComponent(query)}`);
  await card(id)
    .getByRole("button", { name: /Thêm .*vào giỏ/ })
    .click();
}
async function fillCheckout(target = page) {
  await target.getByLabel("Họ và tên").fill("Khách kiểm thử");
  await target.getByLabel("Số điện thoại").fill("0901234567");
  await chooseLocation(target, "Thành phố Hồ Chí Minh");
  await target.getByLabel("Địa chỉ cụ thể").fill("12 Đường mô phỏng");
}
async function chooseLocation(target, province) {
  await target.locator("#checkout-city").click();
  await target.getByRole("option", { name: province, exact: true }).click();
  await target.locator("#checkout-ward").click();
  await target.getByRole("option").first().click();
}
async function checkout() {
  await open("/cart");
  await page.getByRole("button", { name: /Thanh toán \(/ }).click();
  await page.waitForURL("**/checkout");
}
async function audit(name) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const violations = result.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    nodes: nodes.map(({ html, failureSummary }) => ({ html, failureSummary })),
  }));
  accessibility.push({ name, violations });
  assert.deepEqual(violations, [], `${name} accessibility violations`);
}
try {
  await run(
    "A: quick add, synchronized quantities, drawer, cart and VietQR checkout",
    async () => {
      await reset();
      await quickAdd("demo-esp32-wroom-32e", "esp32-wroom-32e");
      assert.equal(await page.locator("dialog[open]").count(), 0);
      await card("demo-esp32-wroom-32e")
        .getByRole("button", { name: /Tăng số lượng/ })
        .click();
      await card("demo-esp32-wroom-32e").getByRole("spinbutton").fill("");
      assert.equal(
        await card("demo-esp32-wroom-32e").getByRole("spinbutton").inputValue(),
        "",
      );
      await card("demo-esp32-wroom-32e").getByRole("spinbutton").fill("2");
      await quickAdd("demo-breadboard-400", "breadboard 400");
      await quickAdd("demo-jumper-wires", "jumper");
      await card("demo-jumper-wires").getByRole("spinbutton").fill("3");
      assert.equal(
        await page.locator("#gio-hang .header-action__count").textContent(),
        "6",
      );
      await page.locator("#gio-hang").click();
      const drawer = page.getByRole("dialog");
      assert.equal(await drawer.locator(".cart-line").count(), 3);
      await page.screenshot({ path: resolve(directory, "drawer-1440.png") });
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () => document.activeElement?.id === "gio-hang",
      );
      await checkout();
      const provinceSearch = page.getByRole("combobox", { name: "Tìm tên tỉnh hoặc thành phố" });
      const wardSearch = page.getByRole("combobox", { name: "Tìm tên phường hoặc xã" });
      const provinceSelect = page.locator("#checkout-city");
      const wardSelect = page.locator("#checkout-ward");
      assert.equal(await provinceSearch.count(), 0);
      await provinceSelect.click();
      await provinceSearch.fill("HA NOI");
      assert.deepEqual(await page.getByRole("option").allTextContents(), ["Thành phố Hà Nội"]);
      await provinceSearch.press("ArrowDown");
      await provinceSearch.press("Enter");
      assert.equal(await provinceSearch.count(), 0);
      assert.equal(await provinceSelect.textContent(), "Thành phố Hà Nội");
      await wardSelect.click();
      await wardSearch.fill("ba dinh");
      assert.deepEqual(await page.getByRole("option").allTextContents(), ["Phường Ba Đình"]);
      await page.getByRole("option", { name: "Phường Ba Đình" }).click();
      await wardSelect.click();
      await wardSearch.fill("khong-co-ket-qua");
      assert.equal(await wardSelect.textContent(), "Phường Ba Đình");
      await page.getByText("Không tìm thấy kết quả.", { exact: true }).waitFor();
      await wardSearch.press("Escape");
      await page.waitForFunction(() => document.activeElement?.id === "checkout-ward");
      await provinceSelect.click();
      await page.getByRole("option", { name: "Thành phố Đà Nẵng", exact: true }).click();
      assert.equal(await wardSelect.textContent(), "Chọn phường / xã");
      await wardSelect.click();
      assert.equal(await wardSearch.inputValue(), "");
      await page.getByLabel("Ghi chú đơn hàng").click();
      assert.equal(await wardSearch.count(), 0);
      assert.equal(await page.getByText(/Thanh toán khi nhận hàng/).count(), 0);
      const note = page.getByLabel("Ghi chú đơn hàng");
      const testAll = "Test toàn bộ linh kiện";
      const testSpecific = "Test theo yêu cầu (vui lòng note các linh kiện cần test)";
      const fullNote = "a".repeat(500);
      await note.fill(fullNote);
      await page.getByRole("radio", { name: testAll }).click();
      assert.equal(await note.inputValue(), fullNote);
      assert.match(await page.locator("#checkout-note-error").textContent(), /500 ký tự/);
      await note.fill("Gọi trước khi giao");
      await page.getByRole("radio", { name: testAll }).check();
      assert.equal(await note.inputValue(), `${testAll}\nGọi trước khi giao`);
      await page.getByRole("radio", { name: testSpecific }).check();
      assert.equal(await note.inputValue(), `${testSpecific}\nGọi trước khi giao`);
      await fillCheckout();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      await page.waitForURL("**/checkout/payment/**");
      assert.match(await page.locator("h1").textContent(), /Hướng dẫn chuyển khoản/);
      assert.match(await page.locator("main").textContent(), /Chờ thanh toán/);
      const saved = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("machmo.orders.v1")),
      );
      assert.equal(saved.orders.length, 1);
      assert.equal(saved.orders[0].items.length, 3);
      assert.equal(
        (
          await page.evaluate(() =>
            JSON.parse(localStorage.getItem("machmo.cart.v1")),
          )
        ).lines.length,
        0,
      );
      await page.screenshot({
        path: resolve(directory, "confirmation-1440.png"),
        fullPage: true,
      });
    },
  );
  await run(
    "B/F: variant identity, direct quantity and bulk tier prices stay consistent",
    async () => {
      await reset();
      await open("/products?q=resistor");
      await card("demo-resistor-10k")
        .getByRole("button", { name: /Chọn phiên bản/ })
        .click();
      const dialog = page.getByRole("dialog");
      assert.ok(
        await dialog
          .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
          .isDisabled(),
      );
      await dialog
        .getByRole("radio", { name: "10kΩ / 1/4W", exact: true })
        .check();
      await dialog.getByRole("spinbutton").fill("20");
      assert.match(await dialog.textContent(), /9\.000/);
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
        .click();
      await card("demo-resistor-10k")
        .getByRole("button", { name: /Chọn phiên bản/ })
        .click();
      await dialog
        .getByRole("radio", { name: "220Ω / 1/4W", exact: true })
        .check();
      await dialog
        .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
        .click();
      await open("/cart");
      assert.equal(await page.locator(".cart-line").count(), 2);
      const row = page
        .locator(".cart-line")
        .filter({ hasText: "MM-R-10K-025" });
      await row.getByRole("spinbutton").fill("100");
      assert.match(await row.locator(".cart-line__price").textContent(), /350/);
      assert.match(
        await row.locator(".cart-line__total").textContent(),
        /35\.000/,
      );
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await row.getByRole("spinbutton").inputValue(), "100");
      await page.getByRole("button", { name: /Thanh toán \(/ }).click();
      assert.match(
        await page.locator(".shopping-totals").textContent(),
        /39\.500/,
      );
    },
  );
  await run(
    "C: partial checkout retains unselected lines and indeterminate selection",
    async () => {
      await reset();
      await quickAdd("demo-dht11", "dht11");
      await quickAdd("demo-breadboard-400", "breadboard 400");
      await open("/cart");
      await page
        .locator(".cart-line")
        .filter({ hasText: "Breadboard" })
        .getByRole("checkbox")
        .uncheck();
      assert.equal(
        await page
          .locator(".cart-toolbar input")
          .evaluate((input) => input.indeterminate),
        true,
      );
      await page.getByRole("button", { name: /Thanh toán \(/ }).click();
      await page.locator(".checkout-items li").first().waitFor();
      assert.equal(await page.locator(".checkout-items li").count(), 1);
      await fillCheckout();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      await page.waitForURL("**/checkout/payment/**");
      await open("/cart");
      assert.equal(await page.locator(".cart-line").count(), 1);
      assert.match(
        await page.locator(".cart-line").textContent(),
        /Breadboard/,
      );
    },
  );
  await run(
    "D/H: Buy Now survives refresh, remains independent of the existing cart",
    async () => {
      await reset();
      await quickAdd("demo-breadboard-400", "breadboard 400");
      const before = await page.evaluate(() =>
        localStorage.getItem("machmo.cart.v1"),
      );
      await open("/products/sensors/dht11");
      await page
        .locator(".pdp-purchase-actions")
        .getByRole("button", { name: "Mua ngay", exact: true })
        .click();
      await page.waitForURL("**/checkout");
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".checkout-items li").first().waitFor();
      assert.equal(await page.locator(".checkout-items li").count(), 1);
      await fillCheckout();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      await page.waitForURL("**/checkout/payment/**");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("machmo.cart.v1")),
        before,
      );
    },
  );
  await run(
    "E: low stock and invalid quantities block checkout with actionable errors",
    async () => {
      await reset();
      await quickAdd("demo-mt3608", "mt3608");
      await open("/cart");
      await page.locator(".cart-line").getByRole("spinbutton").fill("3");
      assert.match(
        await page.locator(".quantity-control__error").textContent(),
        /tối đa 2/,
      );
      assert.ok(
        await page.getByRole("button", { name: /Thanh toán \(/ }).isDisabled(),
      );
      await page.locator(".cart-line").getByRole("spinbutton").fill("2");
      assert.ok(
        await page.getByRole("button", { name: /Thanh toán \(/ }).isEnabled(),
      );
      await page.locator(".cart-line").getByRole("spinbutton").fill("");
      assert.equal(
        await page.locator(".cart-line").getByRole("spinbutton").inputValue(),
        "",
      );
      assert.ok(
        await page.getByRole("button", { name: /Thanh toán \(/ }).isDisabled(),
      );
    },
  );
  await run(
    "G: failed, cancelled, pending, expired and retried payments reuse one order",
    async () => {
      await reset();
      await quickAdd("demo-dht11", "dht11");
      await checkout();
      await fillCheckout();
      await page.getByRole("radio", { name: /Thanh toán trực tuyến/ }).check();
      await page
        .getByRole("button", { name: "Tiếp tục thanh toán", exact: true })
        .click();
      await page.waitForURL("**/checkout/payment/**");
      const url = page.url();
      await page
        .getByRole("button", { name: "Mô phỏng thất bại", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Thử thanh toán lại", exact: true })
        .click();
      assert.equal(page.url(), url);
      await page
        .getByRole("button", { name: "Hủy thanh toán", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Thử thanh toán lại", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Hết hạn thanh toán", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Thử thanh toán lại", exact: true })
        .click();
      await page.reload({ waitUntil: "networkidle" });
      await page
        .getByRole("button", { name: "Mô phỏng thành công", exact: true })
        .click();
      await page.waitForURL("**/checkout/payment/**");
      const saved = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("machmo.orders.v1")),
      );
      assert.equal(saved.orders.length, 1);
      assert.equal(saved.orders[0].paymentStatus, "paid");
      await page
        .getByRole("link", { name: "Theo dõi đơn hàng", exact: true })
        .click();
      await page.getByLabel("Mã xác minh mô phỏng").fill("WRONG");
      await page
        .getByRole("button", { name: "Tra cứu đơn hàng", exact: true })
        .click();
      assert.match(
        await page.locator("#lookup-error").textContent(),
        /chưa đúng/,
      );
      await page.getByLabel("Mã xác minh mô phỏng").fill("DEMO123");
      await page
        .getByRole("button", { name: "Tra cứu đơn hàng", exact: true })
        .click();
      await page.locator(".order-timeline").waitFor();
      await page
        .getByText("Công cụ mô phỏng trạng thái đơn hàng", { exact: true })
        .click();
      await page.getByLabel("Trạng thái minh họa").selectOption("delivered");
      assert.match(
        await page.locator(".order-timeline .is-current").textContent(),
        /Đã giao/,
      );
      await page.getByLabel("Trạng thái minh họa").selectOption("cancelled");
      assert.equal(await page.locator(".order-timeline").count(), 0);
    },
  );
  await run(
    "Validation, coupons, shipping failure, submission failure, bank verification and storage privacy",
    async () => {
      await reset();
      await quickAdd("demo-esp32-wroom-32e", "esp32-wroom-32e");
      await checkout();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      assert.equal(
        await page
          .locator("#checkout-name")
          .evaluate((input) => input === document.activeElement),
        true,
      );
      await fillCheckout();
      await chooseLocation(page, "Tỉnh Cao Bằng");
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      assert.match(
        await page.locator(".checkout-summary [role='alert']").textContent(),
        /chưa có phương thức/,
      );
      await fillCheckout();
      await page.getByText("Bạn có mã giảm giá?", { exact: true }).click();
      for (const code of ["BAD", "HETHAN", "MACHMO10"]) {
        await page.getByLabel("Mã giảm giá", { exact: true }).fill(code);
        await page
          .getByRole("button", { name: "Áp dụng", exact: true })
          .click();
      }
      assert.match(
        await page.locator(".coupon-applied").textContent(),
        /MACHMO10/,
      );
      await page.getByText("Công cụ mô phỏng", { exact: true }).click();
      await page
        .getByRole("checkbox", { name: /Mô phỏng lỗi tạo đơn/ })
        .check();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      assert.match(
        await page.locator(".checkout-summary [role='alert']").textContent(),
        /Chưa tạo đơn/,
      );
      assert.equal(
        await page.getByLabel("Họ và tên").inputValue(),
        "Khách kiểm thử",
      );
      await page
        .getByRole("checkbox", { name: /Mô phỏng lỗi tạo đơn/ })
        .uncheck();
      await page.getByRole("button", { name: /Đặt hàng và xem QR/ }).click();
      await page.waitForURL("**/checkout/payment/**");
      await page
        .getByRole("button", {
          name: "Tôi đã chuyển khoản (mô phỏng)",
          exact: true,
        })
        .click();
      assert.match(
        await page.locator(".payment-status").textContent(),
        /Đang xác minh/,
      );
      const storage = await page.evaluate(() =>
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      );
      for (const sensitive of [
        "0901234567",
        "Khách kiểm thử",
        "12 Đường mô phỏng",
      ])
        assert.ok(!storage.includes(sensitive));
      await page.screenshot({
        path: resolve(directory, "bank-transfer-1440.png"),
        fullPage: true,
      });
    },
  );
  await run(
    "Responsive, keyboard and accessibility checks at all seven required widths",
    async () => {
      await reset();
      await quickAdd("demo-dht11", "dht11");
      await quickAdd("demo-breadboard-400", "breadboard 400");
      await checkout();
      await fillCheckout();
      await page.getByRole("button", { name: /Đặt hàng và xem QR/ }).click();
      await page.waitForURL("**/checkout/payment/**");
      const responsiveOrderId = page.url().split("/").at(-1);
      await quickAdd("demo-dht11", "dht11");
      await quickAdd("demo-breadboard-400", "breadboard 400");
      for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const [name, route] of [
          ["payment", `/checkout/payment/${responsiveOrderId}`],
          ["confirmation", `/checkout/success/${responsiveOrderId}`],
          ["tracking", `/orders/${responsiveOrderId}`],
          ["product", "/products/sensors/dht11"],
          ["cart", "/cart"],
        ]) {
          await open(route);
          if (name === "tracking") {
            await page.getByLabel("Mã xác minh mô phỏng").fill("DEMO123");
            await page
              .getByRole("button", { name: "Tra cứu đơn hàng", exact: true })
              .click();
            await page.locator(".order-timeline").waitFor();
          }
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
            `${name} ${width} overflow`,
          );
          await page.screenshot({
            path: resolve(directory, `${name}-${width}.png`),
            fullPage: true,
          });
          if ([1440, 390].includes(width)) await audit(`${name} ${width}`);
        }
        await page.locator("#gio-hang").click();
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(() =>
            Boolean(document.activeElement?.closest("dialog")),
          ),
          true,
        );
        await page.screenshot({
          path: resolve(directory, `drawer-${width}.png`),
        });
        if ([1440, 390].includes(width)) await audit(`drawer ${width}`);
        await page.keyboard.press("Escape");
        await page.waitForFunction(
          () => document.activeElement?.id === "gio-hang",
        );
        await page.getByRole("button", { name: /Thanh toán \(/ }).click();
        await fillCheckout();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
          `checkout ${width} overflow`,
        );
        await page.screenshot({
          path: resolve(directory, `checkout-${width}.png`),
          fullPage: true,
        });
        if ([1440, 390].includes(width)) await audit(`checkout ${width}`);
        assert.ok(
          await page
            .getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true })
            .isEnabled(),
        );
      }
    },
  );
  await run(
    "I: complete mobile variant-to-checkout journey at 390px",
    async () => {
      await reset();
      await page.setViewportSize({ width: 390, height: 844 });
      await open("/products?q=resistor");
      await card("demo-resistor-10k")
        .getByRole("button", { name: /Chọn phiên bản/ })
        .click();
      await page
        .getByRole("radio", { name: "220Ω / 1/4W", exact: true })
        .check();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
        .click();
      await page.locator("#gio-hang").click();
      await page.getByRole("dialog").getByRole("spinbutton").fill("20");
      await page
        .getByRole("button", {
          name: "Thanh toán sản phẩm đã chọn",
          exact: true,
        })
        .click();
      await fillCheckout();
      await page.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).click();
      await page.waitForURL("**/checkout/payment/**");
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await page.screenshot({
        path: resolve(directory, "confirmation-390.png"),
        fullPage: true,
      });
      await audit("confirmation 390");
    },
  );
  await run(
    "Touch device: mobile variant sheet, drawer quantity editing and VietQR checkout",
    async () => {
      const mobileContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: "reduce",
      });
      const mobile = await mobileContext.newPage();
      mobile.on("pageerror", (error) => errors.push(error.message));
      await mobile.goto(base + "/products?q=resistor", {
        waitUntil: "networkidle",
      });
      await mobile
        .locator('[data-product-id="demo-resistor-10k"]')
        .getByRole("button", { name: /Chọn phiên bản/ })
        .tap();
      await mobile
        .getByRole("radio", { name: "10kΩ / 1/4W", exact: true })
        .check();
      await mobile.getByRole("dialog").getByRole("spinbutton").fill("20");
      await mobile
        .getByRole("dialog")
        .getByRole("button", { name: "Thêm vào giỏ hàng", exact: true })
        .tap();
      await mobile.locator("#gio-hang").tap();
      await mobile.getByRole("dialog").getByRole("spinbutton").fill("100");
      await mobile
        .getByRole("button", {
          name: "Thanh toán sản phẩm đã chọn",
          exact: true,
        })
        .tap();
      await fillCheckout(mobile);
      await mobile.getByRole("button", { name: "Đặt hàng và xem QR mẫu", exact: true }).tap();
      await mobile.waitForURL("**/checkout/payment/**");
      assert.equal(
        await mobile.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await mobile.screenshot({
        path: resolve(directory, "touch-checkout-390.png"),
        fullPage: true,
      });
      await mobileContext.close();
    },
  );
  await run(
    "Empty and corrupt storage, unavailable lines, undo, bulk confirmation and lookup fixtures",
    async () => {
      await reset();
      assert.match(await page.locator("main").textContent(), /đang trống/);
      await page.evaluate(() =>
        localStorage.setItem("machmo.cart.v1", "broken json"),
      );
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.locator(".cart-line").count(), 0);
      await page.evaluate(() =>
        localStorage.setItem(
          "machmo.cart.v1",
          JSON.stringify({
            version: 1,
            lines: [
              { id: "demo-tcs34725", quantity: 1, selected: true },
              { id: "demo-dht11", quantity: 1, selected: true },
            ],
          }),
        ),
      );
      await page.reload({ waitUntil: "networkidle" });
      assert.ok(
        await page
          .locator(".cart-line")
          .filter({ hasText: "TCS34725" })
          .getByRole("checkbox")
          .isDisabled(),
      );
      await page.getByRole("button", { name: /Thanh toán \(/ }).click();
      await page.locator(".checkout-items li").waitFor();
      assert.equal(await page.locator(".checkout-items li").count(), 1);
      await open("/cart");
      await page
        .locator(".cart-line")
        .filter({ hasText: "DHT11" })
        .getByRole("button", { name: /Xóa/ })
        .click();
      await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
      assert.equal(await page.locator(".cart-line").count(), 2);
      await page.getByRole("button", { name: /Xóa đã chọn/ }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Giữ lại", exact: true })
        .click();
      assert.equal(await page.locator(".cart-line").count(), 2);
      await open("/track-order");
      await page
        .getByText("Đơn mẫu trên trình duyệt này (0)", { exact: true })
        .click();
      await page
        .getByRole("button", { name: "Nạp đơn hàng minh họa", exact: true })
        .click();
      await page
        .getByLabel("Mã đơn hàng", { exact: true })
        .fill("MM-DEMO-DELIVERED");
      await page.getByLabel("Mã xác minh mô phỏng").fill("DEMO123");
      await page
        .getByRole("button", { name: "Tra cứu đơn hàng", exact: true })
        .click();
      await page.locator(".order-timeline").waitFor();
      assert.match(
        await page.locator(".order-timeline .is-current").textContent(),
        /Đã giao/,
      );
    },
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    JSON.stringify({
      checks: checks.length,
      accessibilityScans: accessibility.length,
      uncaughtErrors: errors.length,
      backendRequests: requests.length,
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
    JSON.stringify({ checks, errors, requests, accessibility }, null, 2) + "\n",
  );
  await browser.close();
}
