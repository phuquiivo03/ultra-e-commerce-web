// Presentation-only browser checks. Fixtures and transport adapters are isolated
// from the app, Supabase and real customer data. The existing database-backed
// validate-admin-orders.mjs remains the integration check for actual RPCs.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { build } from "esbuild";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loadLocalTypeScript } from "../tests/load-typescript.mjs";

const { permissions } = loadLocalTypeScript("src/lib/auth/permissions.ts");
const { parseOrderFilters, orderFilterQuery } = loadLocalTypeScript(
  "src/lib/admin/orders/model.ts",
);
const { orderStatuses, orderStatusLabels } =
  loadLocalTypeScript("src/lib/orders.ts");
const artifacts =
  process.env.MACHMO_UI_ARTIFACT_DIR ??
  resolve(tmpdir(), "machmo-admin-order-list");
const orders = Array.from({ length: 24 }, (_, index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  lookup_code: `MM-BFE017${String(index).padStart(20, "0")}C2AE3B`,
  created_at: new Date(Date.UTC(2026, 11, 4, 13, 45 - index)).toISOString(),
  customer_name:
    index === 0
      ? `nguyễn Văn An ${"Tên khách hàng rất dài ".repeat(8)}`
      : `Khách hàng ${index + 1}`,
  phone: index === 0 ? "" : "0901234567",
  is_guest: index % 2 === 0,
  total: index === 0 ? 123456789012 : 2348000 + index * 1000,
  payment_method:
    index === 1 || index === 5 || index === 6
      ? "bank_transfer"
      : index === 7
        ? "store"
        : index === 8
          ? "constructor"
          : "cod",
  payment_status:
    index === 1 || index === 5
      ? "paid"
      : index === 3
        ? "failed"
        : index === 8
          ? "constructor"
          : "pending",
  status: orderStatuses[index % 6],
  shipping_name:
    index === 1
      ? null
      : "Giao hàng tiêu chuẩn với tên phương thức vận chuyển rất dài — thử nghiệm",
  version: 0,
  inventory_status: index === 9 ? "legacy_unknown" : "deducted",
  item_count: index === 0 ? 123 : 3,
  quantity: index === 0 ? 999 : 5,
}));
// These four rows exercise prerequisite failures while at the first step.
for (const index of [6, 7, 8, 9]) orders[index].status = "new";
let readOnly = false;
let failSearch = false;
const requests = [];
const mutations = [];
const list = (filters, search = "") => {
  const matching = orders.filter(
    (order) =>
      (!filters.status || order.status === filters.status) &&
      (!filters.paymentStatus ||
        order.payment_status === filters.paymentStatus) &&
      (!filters.paymentMethod ||
        order.payment_method === filters.paymentMethod) &&
      (!search ||
        `${order.lookup_code} ${order.customer_name} ${order.phone}`
          .toLocaleLowerCase("vi")
          .includes(search.toLocaleLowerCase("vi"))),
  );
  const counts = Object.fromEntries(
    orderStatuses.map((status) => [
      status,
      matching.filter((order) => order.status === status).length,
    ]),
  );
  const sorted = [...matching].sort((a, b) =>
    filters.sort === "total_desc"
      ? b.total - a.total
      : filters.sort === "total_asc"
        ? a.total - b.total
        : filters.sort === "oldest"
          ? a.created_at.localeCompare(b.created_at)
          : b.created_at.localeCompare(a.created_at),
  );
  return {
    orders: sorted.slice(
      (filters.page - 1) * filters.pageSize,
      filters.page * filters.pageSize,
    ),
    total: matching.length,
    counts,
    stats: {
      created_today: 24,
      new: 7,
      confirmed: 3,
      packing: 3,
      shipping: 3,
      delivered_today: 4,
      delivered_unknown: 0,
    },
    shippingMethods: [],
  };
};
const bundle = await build({
  entryPoints: ["tests/admin-orders/list-browser-entry.tsx"],
  bundle: true,
  write: false,
  outdir: resolve(tmpdir(), "machmo-admin-order-list-bundle"),
  format: "iife",
  jsx: "automatic",
  alias: {
    "next/navigation": resolve("tests/admin-orders/next-navigation.ts"),
    "next/link": resolve("tests/admin-orders/next-link.tsx"),
  },
  plugins: [
    {
      name: "isolate-sign-out",
      setup(builder) {
        builder.onResolve(
          { filter: /^@\/components\/auth\/sign-out$/ },
          () => ({ path: "sign-out", namespace: "fixture" }),
        );
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: "export const SignOut = () => null;",
          loader: "js",
        }));
      },
    },
  ],
  define: { "process.env.NODE_ENV": '"development"' },
});
const css = (
  await Promise.all(
    [
      "src/app/globals.css",
      "src/app/admin/admin.css",
      "src/app/admin/orders/orders.css",
    ].map((path) => readFile(path, "utf8")),
  )
).join("\n");
let origin;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  if (url.pathname === "/bundle.js") {
    res.setHeader("Content-Type", "application/javascript");
    res.end(
      bundle.outputFiles.find((file) => file.path.endsWith(".js"))?.text ??
        bundle.outputFiles[0].text,
    );
  } else if (url.pathname === "/styles.css") {
    res.setHeader("Content-Type", "text/css");
    res.end(css);
  } else if (url.pathname === "/test/data") {
    const path = new URL(url.searchParams.get("path"), origin);
    const filters = parseOrderFilters(Object.fromEntries(path.searchParams));
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        filters,
        initial: list(filters),
        capabilities: Object.fromEntries(
          permissions.map((permission) => [permission, !readOnly]),
        ),
      }),
    );
  } else if (url.pathname === "/api/admin/orders") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    requests.push(body);
    res.setHeader("Content-Type", "application/json");
    if (body.action === "list") {
      res.statusCode = failSearch ? 503 : 200;
      res.end(
        JSON.stringify(
          failSearch
            ? { error: "Không thể tìm kiếm lúc này." }
            : list(parseOrderFilters(body.filters), body.search),
        ),
      );
    } else {
      mutations.push(body);
      // Delay only the fake response to exercise duplicate-submission handling.
      setTimeout(() => res.end(JSON.stringify({ success: true })), 150);
    }
  } else {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(
      '<!doctype html><html lang="vi"><head><title>Kiểm thử danh sách đơn hàng</title><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>',
    );
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
origin = `http://127.0.0.1:${server.address().port}`;
const checks = [];
const checked = (name) => {
  checks.push(name);
  console.log(`PASS ${name}`);
};
const consoleErrors = [];
let browser;
try {
  await mkdir(artifacts, { recursive: true });
  browser = await chromium.launch({
    headless: true,
    ...(existsSync(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    )
      ? {
          executablePath:
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        }
      : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await page.goto(`${origin}/admin/orders`);
  const rows = page.locator(".oms-table tbody tr");
  await expect(rows).toHaveCount(20);
  assert.deepEqual(await page.locator(".oms-table th").allTextContents(), [
    "Đơn hàng",
    "Khách hàng",
    "Tổng tiền",
    "Thanh toán",
    "Trạng thái",
    "Thao tác",
  ]);
  const row = (index) =>
    rows.filter({
      has: page.getByRole("link", {
        name: orders[index].lookup_code,
        exact: true,
      }),
    });
  await expect(row(0).locator("time")).toContainText(/0?4\/12\/(?:2026|26)/);
  await expect(row(0)).toContainText("20:45");
  await expect(row(0)).toContainText("nguyễn Văn An");
  await expect(row(0)).toContainText("Chưa có số điện thoại");
  await expect(row(0)).toContainText("Khách vãng lai");
  await expect(row(1)).toContainText("Đã đăng ký");
  await expect(row(0)).toContainText("123 mặt hàng · 999 SP");
  await expect(row(0).locator(".oms-money")).toContainText("123.456.789.012");
  assert.match(
    await row(0).locator(".oms-reference").innerText(),
    /^MM-BFE017.*….*C2AE3B$/,
  );
  await expect(row(0).locator(".oms-reference")).toHaveAttribute(
    "title",
    orders[0].lookup_code,
  );
  await expect(row(0).locator(".oms-cell-name")).toHaveAttribute(
    "title",
    orders[0].customer_name,
  );
  await expect(row(0).locator(".oms-shipping")).toHaveAttribute(
    "title",
    orders[0].shipping_name,
  );
  await expect(row(0).locator(".oms-shipping__test")).toHaveText("Thử nghiệm");
  await expect(row(1).locator(".oms-shipping")).toHaveCount(0);
  await expect(row(0).locator(".oms-payment-method")).toHaveText("COD");
  await expect(row(0).locator(".oms-payment-method")).toHaveAttribute(
    "aria-label",
    "Thanh toán khi nhận hàng",
  );
  await expect(row(1).locator(".oms-payment-method")).toHaveText(
    "Chuyển khoản",
  );
  await expect(row(8).locator(".oms-payment-method")).toHaveText(
    "Chưa xác định",
  );
  for (const [index, label] of [
    [0, "Chờ thanh toán"],
    [1, "Đã thanh toán"],
    [3, "Thanh toán thất bại"],
    [8, "Chưa xác định"],
  ])
    await expect(row(index).locator(".oms-payment-status")).toHaveText(label);
  for (let index = 0; index < 6; index++)
    await expect(row(index).locator(".oms-badge")).toHaveText(
      orderStatusLabels[orderStatuses[index]],
    );
  checked(
    "six columns, long values, original names, totals, counts, timezone, customer types, every status and safe fallbacks",
  );

  await row(0)
    .getByRole("button", { name: "Sao chép mã đơn hàng đầy đủ" })
    .click();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    orders[0].lookup_code,
  );
  const trigger = row(0).getByRole("button", { name: /^Thao tác cho đơn/ });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Xem chi tiết" }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    menu.getByRole("menuitem", { name: "Hủy đơn hàng" }),
  ).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "Sao chép mã đơn hàng" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    orders[0].lookup_code,
  );
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await expect(
    menu.getByRole("menuitem", { name: "Hủy đơn hàng" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
  await trigger.click();
  await page.getByRole("heading", { name: "Quản lý đơn hàng" }).click();
  await expect(menu).toHaveCount(0);
  checked(
    "full-reference copy from both controls and menu keyboard navigation with focus restoration",
  );

  for (const [index, label, title] of [
    [0, "Xác nhận", "Xác nhận đơn hàng"],
    [1, "Đóng gói", "Bắt đầu đóng gói"],
    [2, "Bàn giao", "Bàn giao vận chuyển"],
    [3, "Hoàn thành", "Xác nhận đã giao"],
  ]) {
    await row(index).getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText(title);
    await page.keyboard.press("Escape");
  }
  for (const index of [4, 5])
    await expect(
      row(index).locator(
        ".oms-actions--compact > button:not(.oms-overflow-trigger)",
      ),
    ).toHaveCount(0);
  for (const index of [6, 7, 8])
    await expect(
      row(index).getByRole("button", { name: "Xác nhận", exact: true }),
    ).toBeDisabled();
  await expect(
    row(9).getByRole("button", { name: "Xác nhận", exact: true }),
  ).toBeDisabled();
  await row(6)
    .getByRole("button", { name: /^Thao tác cho đơn/ })
    .click();
  await menu.getByRole("menuitem", { name: "Xác nhận thanh toán" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Xác nhận tiền thực nhận",
  );
  await page.getByRole("spinbutton").fill(String(orders[6].total));
  await page
    .getByRole("textbox", { name: "Mã giao dịch ngân hàng" })
    .fill("UI-TEST-ONLY");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Xác nhận đã nhận tiền", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.equal(mutations.at(-1).action, "payment");
  assert.equal(mutations.at(-1).payload.verified, true);
  assert.equal(mutations.at(-1).version, orders[6].version);
  await trigger.click();
  await menu.getByRole("menuitem", { name: "Hủy đơn hàng" }).click();
  await page
    .getByRole("textbox", { name: "Lý do hủy đơn hàng" })
    .fill("Lý do kiểm thử giao diện");
  await page.getByRole("button", { name: "Giữ đơn hàng" }).click();
  assert.equal(mutations.length, 1);
  await trigger.click();
  await menu.getByRole("menuitem", { name: "Hủy đơn hàng" }).click();
  await page
    .getByRole("textbox", { name: "Lý do hủy đơn hàng" })
    .fill("Lý do kiểm thử giao diện");
  await page.getByRole("button", { name: "Xác nhận hủy" }).click();
  await expect(
    page.getByRole("button", { name: "Đang xử lý…" }),
  ).toBeDisabled();
  await page
    .getByRole("dialog")
    .locator("form")
    .evaluate((form) => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.equal(mutations.length, 2);
  assert.equal(mutations.at(-1).action, "cancel");
  assert.equal(mutations.at(-1).payload.reason, "Lý do kiểm thử giao diện");
  for (const [index, payment, cancel] of [
    [1, false, false],
    [4, true, false],
    [5, false, false],
  ]) {
    await row(index)
      .getByRole("button", { name: /^Thao tác cho đơn/ })
      .click();
    await expect(
      menu.getByRole("menuitem", { name: "Xác nhận thanh toán" }),
    ).toHaveCount(payment ? 1 : 0);
    await expect(
      menu.getByRole("menuitem", { name: "Hủy đơn hàng" }),
    ).toHaveCount(cancel ? 1 : 0);
    await page.keyboard.press("Escape");
  }
  checked(
    "existing transition/payment/cancellation dialogs, prerequisites, terminal actions, eligibility, payloads and duplicate prevention",
  );

  await page.getByRole("button", { name: "Trang sau" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(rows).toHaveCount(4);
  await page.getByRole("combobox", { name: "Số dòng" }).selectOption("50");
  await expect(rows).toHaveCount(24);
  await page
    .getByRole("combobox", { name: "Sắp xếp" })
    .selectOption("total_asc");
  await expect(page).toHaveURL(/sort=total_asc/);
  await expect(rows.first()).toContainText("Khách hàng 2");
  await page
    .getByRole("combobox", { name: "Phương thức thanh toán", exact: true })
    .selectOption("bank_transfer");
  await expect(rows).toHaveCount(3);
  await page
    .getByRole("button", { name: "Bỏ bộ lọc Chuyển khoản ngân hàng" })
    .click();
  await expect(rows).toHaveCount(24);
  await page.getByRole("searchbox").fill("0901234567");
  await expect(rows).toHaveCount(23);
  assert.ok(!page.url().includes("0901234567"));
  assert.equal(requests.at(-1).action, "list");
  await page.getByRole("searchbox").fill("Không có đơn phù hợp");
  await expect(
    page.getByText("Không có đơn hàng phù hợp.", { exact: true }),
  ).toBeVisible();
  failSearch = true;
  await page.getByRole("searchbox").fill("Lỗi tìm kiếm");
  await expect(page.getByRole("alert")).toContainText(
    "Không thể tìm kiếm lúc này.",
  );
  failSearch = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Xóa bộ lọc", exact: true })
    .first()
    .click();
  await expect(rows).toHaveCount(20);
  await page.getByRole("button", { name: /^Đã hủy \(/ }).click();
  await expect(page).toHaveURL(/status=cancelled/);
  checked(
    "search stays in POST, filters, sorting and pagination preserve transport and URL behavior; empty/error/retry states work",
  );

  readOnly = true;
  await page.goto(`${origin}/admin/orders`);
  await expect(rows).toHaveCount(20);
  await expect(
    page.locator(".oms-actions--compact > button:not(.oms-overflow-trigger)"),
  ).toHaveCount(0);
  await row(6)
    .getByRole("button", { name: /^Thao tác cho đơn/ })
    .click();
  await expect(menu.getByRole("menuitem")).toHaveCount(2);
  await menu.getByRole("menuitem", { name: "Xem chi tiết" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/orders/${orders[6].id}\\?`));
  await page.goto(
    `${origin}/admin/orders?${orderFilterQuery(parseOrderFilters({ sort: "oldest" }))}`,
  );
  await expect(rows).toHaveCount(20);
  await row(6)
    .getByRole("link", { name: orders[6].lookup_code, exact: true })
    .click();
  await expect(page).toHaveURL(/sort=oldest/);
  assert.ok(page.url().includes(`/admin/orders/${orders[6].id}?`));
  readOnly = false;
  checked(
    "restricted staff retain navigation/copy only; reference and menu links preserve detail routes and return filters",
  );

  await page.goto(`${origin}/admin/orders`);
  await expect(rows).toHaveCount(20);
  for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.locator(".oms-table-scroll").evaluate((element) => {
      element.scrollLeft = 0;
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      `page overflow at ${width}`,
    );
    const dimensions = await rows.first().evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      cells: [...element.cells].map((cell) => ({
        width: cell.clientWidth,
        scrollWidth: cell.scrollWidth,
      })),
    }));
    assert.ok(
      dimensions.height >= 88 && dimensions.height <= 100,
      `row height at ${width}: ${dimensions.height}`,
    );
    assert.ok(
      dimensions.cells.every((cell) => cell.scrollWidth <= cell.width + 1),
      `cell content overflow at ${width}`,
    );
    await page.screenshot({
      path: resolve(artifacts, `list-${width}.png`),
      fullPage: true,
    });
    await page.locator(".oms-table-scroll").evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await row(0)
      .getByRole("button", { name: /^Thao tác cho đơn/ })
      .click();
    await expect(menu).toBeVisible();
    const bounds = await menu.boundingBox();
    assert.ok(
      bounds.x >= 0 && bounds.x + bounds.width <= width,
      `menu outside viewport at ${width}`,
    );
    await page.keyboard.press("Escape");
  }
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  await writeFile(
    resolve(artifacts, "accessibility.json"),
    JSON.stringify(accessibility.violations, null, 2),
  );
  assert.deepEqual(
    accessibility.violations.map(({ id, nodes }) => ({
      id,
      count: nodes.length,
    })),
    [],
  );
  await row(0)
    .getByRole("button", { name: /^Thao tác cho đơn/ })
    .click();
  const menuAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    menuAccessibility.violations.map(({ id, nodes }) => ({
      id,
      count: nodes.length,
    })),
    [],
  );
  await page.keyboard.press("Escape");
  await page.goto(`${origin}/admin/orders?skeleton=1`);
  await expect(page.locator(".oms-table th")).toHaveCount(6);
  await expect(rows).toHaveCount(5);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  );
  checked(
    "six viewport widths, sidebar-aware containment, readable row height, unclipped menus, skeleton and axe WCAG A/AA",
  );
  assert.deepEqual(consoleErrors, []);
  await writeFile(
    resolve(artifacts, "results.json"),
    JSON.stringify(
      {
        passed: checks.length,
        checks,
        consoleErrors,
        transport:
          "isolated presentation fixtures; real components and CSS; adapted Next navigation and API responses",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Passed ${checks.length} presentation check groups. Artifacts: ${artifacts}`,
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
