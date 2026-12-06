// Isolated component/HTTP presentation harness. Payment authorization and atomic
// transitions are tested separately against the real local PostgreSQL RPCs.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
import sharp from "sharp";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loadLocalTypeScript } from "../tests/load-typescript.mjs";
import { loadServer } from "../tests/admin-orders/load-server.mjs";
const payment = loadLocalTypeScript("src/lib/payments/vietqr.ts");
// Receiving account/name from the provider's public documentation example.
const bank = {
  bankBin: "970415",
  bankName: "VietinBank",
  accountNumber: "113366668888",
  accountName: "QUY VAC XIN COVID",
  zaloUrl: "https://zalo.me/test-fixture",
};
const base = {
  id: "00000000-0000-4000-8000-000000000001",
  code: "MM-" + "A".repeat(32),
  createdAt: new Date().toISOString(),
  status: "new",
  paymentMethod: "bank_transfer",
  paymentStatus: "pending",
  paymentReference: "MM1234567890ABCDEF1234",
  paymentBank: bank,
  paymentReportedAt: null,
  paymentVerifiedAt: null,
  subtotal: 2000,
  shippingFee: 25000,
  discount: 0,
  total: 27000,
  shippingName: "Kiểm thử",
  estimate: null,
  items: [],
};
let order = structuredClone(base),
  failQr = false,
  reportCount = 0,
  qrRequests = 0;
const { paymentQrImage } = loadServer("src/lib/server/vietqr-image.ts", {
  "@/lib/payments/vietqr": payment,
  sharp: { default: sharp },
});
const png = await paymentQrImage(bank, order.total, order.paymentReference);
const bundle = await build({
  entryPoints: ["tests/vietqr/browser-entry.tsx"],
  bundle: true,
  write: false,
  format: "iife",
  jsx: "automatic",
  alias: {
    "@/components/storefront-interactions": resolve(
      "tests/vietqr/storefront.ts",
    ),
    "next/link": resolve("tests/admin-orders/next-link.tsx"),
  },
  define: { "process.env.NODE_ENV": '"development"' },
});
const css = (
  await Promise.all(
    ["src/app/globals.css", "src/app/shopping-enhancements.css", "src/components/shopping/vietqr.css"].map((path) =>
      readFile(path, "utf8"),
    ),
  )
).join("\n");
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const json = (data, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    });
    res.end(JSON.stringify(data));
  };
  if (path === "/bundle.js") {
    res.writeHead(200, { "Content-Type": "text/javascript" });
    res.end(bundle.outputFiles[0].text);
    return;
  }
  if (path === "/style.css") {
    res.writeHead(200, { "Content-Type": "text/css" });
    res.end(css);
    return;
  }
  if (path === "/test/order") {
    json(order);
    return;
  }
  if (path === "/api/orders/payment/qr") {
    qrRequests++;
    if (failQr) {
      json(
        {
          error:
            "Chưa thể tải mã QR. Bạn vẫn có thể sao chép thông tin để chuyển khoản thủ công.",
        },
        502,
      );
      return;
    }
    res.writeHead(200, {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
    });
    res.end(png);
    return;
  }
  if (path === "/api/orders/payment/report") {
    if (!order.paymentReportedAt) {
      reportCount++;
      order.paymentReportedAt = new Date().toISOString();
    }
    json({ order });
    return;
  }
  if (path === "/api/orders/lookup") {
    json({ order });
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(
    '<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kiểm thử VietQR</title><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>',
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  permissions: ["clipboard-read", "clipboard-write"],
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
});
const page = await context.newPage();
const checks = [];
const checked = (name) => {
  checks.push(name);
  console.log(`PASS ${name}`);
};
try {
  await page.goto(origin);
  await expect(page.getByRole("img", { name: /Mã VietQR/ })).toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("link", { name: "Lưu mã QR" }).click();
  const download = await downloadEvent;
  assert.equal(
    download.suggestedFilename(),
    `VietQR-${order.paymentReference}.png`,
  );
  assert.equal(
    (await readFile(await download.path())).subarray(0, 8).toString("hex"),
    "89504e470d0a1a0a",
  );
  for (const [label, value] of [
    ["Sao chép số tài khoản", bank.accountNumber],
    ["Sao chép số tiền", String(order.total)],
    ["Sao chép nội dung chuyển khoản", order.paymentReference],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      value,
    );
  }
  await page
    .getByRole("button", { name: "Sao chép nội dung gửi Zalo" })
    .click();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(message.includes(order.code));
  assert.ok(message.includes(order.paymentReference));
  assert.ok(!message.includes("secure-proof"));
  await expect(
    page.getByRole("link", { name: "Gửi xác nhận qua Zalo" }),
  ).toHaveAttribute("href", bank.zaloUrl);
  await expect(
    page.getByRole("link", { name: "Gửi xác nhận qua Zalo" }),
  ).toHaveAttribute("rel", "noopener noreferrer");
  checked(
    "real provider QR loads; PNG download, three copy actions and safe Zalo message/contact work",
  );
  await mkdir("artifacts/vietqr", { recursive: true });
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: `artifacts/vietqr/payment-${width}.png`,
      fullPage: true,
    });
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(axe.violations, []);
  }
  checked(
    "desktop, tablet and mobile payment views avoid overflow and pass axe WCAG A/AA checks",
  );
  failQr = true;
  await page.reload();
  await expect(page.getByText(/Chưa thể tải mã QR/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sao chép số tài khoản", exact: true }),
  ).toBeVisible();
  failQr = false;
  await page.getByRole("button", { name: "Thử tải lại mã QR" }).click();
  await expect(page.getByRole("img", { name: /Mã VietQR/ })).toBeVisible();
  checked(
    "provider failure retains manual transfer details and retry does not create another order",
  );
  const before = qrRequests;
  await page
    .getByRole("button", { name: "Tôi đã chuyển khoản", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Đang chờ shop xác nhận" }),
  ).toBeVisible();
  assert.equal(reportCount, 1);
  assert.equal(order.paymentStatus, "pending");
  assert.equal(order.status, "new");
  assert.equal(qrRequests, before);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Đang chờ shop xác nhận" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tôi đã chuyển khoản", exact: true }),
  ).toHaveCount(0);
  checked(
    "transfer report survives a return visit, stays pending, and does not refetch the QR on status refresh",
  );
  order = {
    ...order,
    status: "confirmed",
    paymentStatus: "paid",
    confirmedAt: new Date().toISOString(),
    paymentVerifiedAt: new Date().toISOString(),
  };
  await page
    .getByRole("button", { name: "Kiểm tra trạng thái", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Đã thanh toán", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /Mã VietQR/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Gửi xác nhận qua Zalo" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sao chép số tiền", exact: true }),
  ).toHaveCount(0);
  checked(
    "refresh shows verified payment and removes active transfer instructions",
  );
  order = { ...base, status: "cancelled" };
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Đơn hàng đã hủy" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Liên hệ shop qua Zalo" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /Mã VietQR/ })).toHaveCount(0);
  checked("cancelled orders offer support without another payment action");
  await writeFile(
    "artifacts/vietqr/browser-results.json",
    JSON.stringify(
      {
        passed: checks.length,
        checks,
        scope:
          "isolated component and HTTP harness; bank transitions covered by local SQL integration suite",
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
