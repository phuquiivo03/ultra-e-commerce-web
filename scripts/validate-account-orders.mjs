import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import pg from "pg";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";
const expect = playwrightExpect.configure({ timeout: 30000 });

const env = {
  ...parseEnv(await readFile(".env.local", "utf8")),
  ...process.env,
};
const base = process.env.SUPABASE_BROWSER_BASE_URL ?? "http://127.0.0.1:3000";
assert.ok(
  ["127.0.0.1", "localhost"].includes(new URL(base).hostname),
  "Use a loopback app server",
);
assert.ok(
  ["local", "staging"].includes(env.MACHMO_ENV),
  "Use a development or staging Supabase project",
);
if (env.MACHMO_ENV === "staging")
  assert.equal(
    env.NEXT_PUBLIC_SUPABASE_URL,
    `https://${env.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co`,
  );
else
  assert.ok(
    ["127.0.0.1", "localhost"].includes(
      new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname,
    ),
  );
assert.equal(env.NEXT_PUBLIC_CATALOG_SOURCE ?? "database", "database");
const db =
  env.MACHMO_ENV === "staging"
    ? await connectCloud(await cloudEnvironment())
    : new pg.Client({
        connectionString:
          "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
      });
if (env.MACHMO_ENV === "local") await db.connect();

const admin = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const artifacts = "artifacts/account-orders";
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
const userIds = [],
  orderIds = [],
  contexts = [],
  checks = [],
  errors = [];
const fixtureProductId = randomUUID();
const checked = (name) => {
  checks.push(name);
  console.log(`PASS ${name}`);
};
function success(result) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function actor() {
  const password = randomBytes(32).toString("base64url");
  const email = `orders-test-${randomUUID()}@example.invalid`;
  const { user } = success(
    await admin.auth.admin.createUser({ email, password, email_confirm: true }),
  );
  userIds.push(user.id);
  await db.query(
    "insert into public.profiles(id,full_name,phone,address) values($1,$2,$3,$4) on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,address=excluded.address",
    [user.id, "Nguyễn Minh Anh", "0900000000", "Địa chỉ kiểm thử tạm"],
  );
  const jar = new Map();
  const client = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => [...jar.values()],
        setAll: (values) =>
          values.forEach((value) => jar.set(value.name, value)),
      },
    },
  );
  success(await client.auth.signInWithPassword({ email, password }));
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  contexts.push(context);
  await context.addCookies(
    [...jar.values()].map(({ name, value }) => ({
      name,
      value,
      domain: new URL(base).hostname,
      path: "/",
    })),
  );
  return { id: user.id, client, context };
}

try {
  const a = await actor();
  const b = await actor();
  await db.query(
    "insert into public.products(id,slug,sku,name,status) values($1,$2,$3,$4,'draft')",
    [
      fixtureProductId,
      `orders-test-${fixtureProductId}`,
      `ORDERS-TEST-${fixtureProductId}`,
      "Order history test fixture",
    ],
  );
  const statuses = [
    "new",
    "shipping",
    "delivered",
    "confirmed",
    "cancelled",
    "new",
    "delivered",
  ];
  const fixtures = statuses.map((status, index) => {
    const id = randomUUID();
    orderIds.push(id);
    return {
      id,
      user_id: a.id,
      lookup_code: `MM-${randomBytes(16).toString("hex").toUpperCase()}`,
      customer_name: "Nguyễn Minh Anh",
      phone: "0900000000",
      address: "Địa chỉ kiểm thử tạm",
      status,
      payment_method: "cod",
      payment_status: status === "delivered" ? "paid" : "pending",
      subtotal: index === 0 ? 439000 : 395000,
      shipping_fee: 30000,
      total: index === 0 ? 469000 : 425000,
      inventory_status: "legacy",
      created_at: new Date(Date.now() - index * 86400000).toISOString(),
    };
  });
  await db.query(
    `insert into public.orders(id,user_id,lookup_code,customer_name,phone,address,status,payment_method,payment_status,subtotal,shipping_fee,total,inventory_status,created_at)
    select id,user_id,lookup_code,customer_name,phone,address,status,payment_method,payment_status,subtotal,shipping_fee,total,inventory_status,created_at from jsonb_populate_recordset(null::public.orders,$1::jsonb)`,
    [JSON.stringify(fixtures)],
  );
  const items = fixtures
    .flatMap((order, index) => [
      {
        order_id: order.id,
        product_name:
          index % 2 === 0
            ? "Board phát triển ESP32-S3 WiFi + Bluetooth"
            : "Cảm biến khoảng cách siêu âm HC-SR04",
        variant_name: "Phiên bản tiêu chuẩn",
        price: 180000,
        quantity: 2,
      },
      {
        order_id: order.id,
        product_name: "Cáp USB Type-C truyền dữ liệu",
        variant_name: "1 mét",
        price: 35000,
        quantity: 1,
      },
      ...(index === 0
        ? [
            {
              order_id: order.id,
              product_name: "Dây cắm breadboard 40 sợi",
              price: 22000,
              quantity: 2,
            },
          ]
        : []),
    ])
    .map((item, index) => ({
      ...item,
      product_id: fixtureProductId,
      sku_snapshot: `ORDER-TEST-ITEM-${index}`,
    }));
  await db.query(
    `insert into public.order_items(order_id,product_id,sku_snapshot,product_name,variant_name,price,quantity)
    select order_id,product_id,sku_snapshot,product_name,variant_name,price,quantity from jsonb_populate_recordset(null::public.order_items,$1::jsonb)`,
    [JSON.stringify(items)],
  );

  const visible = success(
    await a.client.from("orders").select("id").eq("user_id", a.id),
  );
  assert.equal(visible.length, 7);
  const denied = success(
    await b.client.from("orders").select("id").eq("user_id", a.id),
  );
  assert.equal(denied.length, 0);
  checked("Real Supabase queries isolate order owners A/B");

  const anonymous = await browser.newContext();
  contexts.push(anonymous);
  const anonPage = await anonymous.newPage();
  await anonPage.goto(`${base}/account/orders?status=shipping`);
  await expect(anonPage).toHaveURL(/\/login\?next=/);
  assert.ok(
    new URL(anonPage.url()).searchParams
      .get("next")
      .includes("/account/orders?status=shipping"),
  );
  checked("Anonymous users return to their filtered orders after login");

  const emptyPage = await b.context.newPage();
  await emptyPage.goto(`${base}/account/orders`);
  await expect(
    emptyPage.getByRole("heading", { name: "Đơn hàng đầu tiên đang chờ bạn" }),
  ).toBeVisible();
  const otherOrder = await b.context.request.post(`${base}/api/orders/lookup`, {
    headers: { Origin: base },
    data: { code: fixtures[0].lookup_code },
  });
  assert.equal(otherOrder.status(), 404, await otherOrder.text());
  checked(
    "A different account sees an empty state and cannot open another owner's details",
  );

  const page = await a.context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(30000);
  await page.goto(`${base}/account/orders`);
  await expect(
    page.getByRole("heading", { name: "Đơn hàng của tôi." }),
  ).toBeVisible();
  await expect(page.locator(".customer-order-card")).toHaveCount(5);
  await expect(page.locator(".orders-overview dd")).toHaveText(["7", "4", "2"]);
  await expect(page.locator(".customer-order-card").first()).toContainText(
    "+ 1 mặt hàng khác trong đơn",
  );
  await expect(page.locator(".orders-pagination")).toContainText(
    "1–5 trong 7 đơn hàng",
  );
  checked(
    "Newest orders display product snapshots, totals, statuses, counts and pagination",
  );

  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.screenshot({
      path: `${artifacts}/orders-${width}.png`,
      fullPage: true,
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `No horizontal overflow at ${width}px`,
    );
  }
  checked("Responsive list fits desktop, tablet and phone viewports");
  await page.setViewportSize({ width: 1440, height: 1100 });
  const accessibility = await new AxeBuilder({ page })
    .include("main")
    .analyze();
  await writeFile(
    `${artifacts}/accessibility.json`,
    JSON.stringify(accessibility.violations, null, 2),
  );
  assert.deepEqual(
    accessibility.violations
      .filter((v) => ["critical", "serious"].includes(v.impact))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    [],
  );
  checked("Order list has no serious or critical accessibility violations");

  const filters = page.getByRole("navigation", {
    name: "Lọc trạng thái đơn hàng",
  });
  await filters.getByRole("link", { name: "Đang giao 1", exact: true }).click();
  await expect(page.locator(".customer-order-card")).toHaveCount(1);
  await expect(page.locator(".customer-order-card")).toContainText("Đang giao");
  await filters.getByRole("link", { name: "Tất cả 7", exact: true }).click();
  await expect(page.locator(".customer-order-card")).toHaveCount(5);
  await page
    .getByRole("searchbox", { name: "Tìm theo mã đơn hàng hoặc tên sản phẩm" })
    .fill("ESP32");
  await page
    .locator(".orders-search")
    .getByRole("button", { name: "Tìm kiếm" })
    .click();
  await expect(page.locator(".customer-order-card")).toHaveCount(4);
  await expect(page.locator(".customer-order-card").first()).toContainText(
    "Cáp USB Type-C",
  );
  await page
    .getByRole("searchbox", { name: "Tìm theo mã đơn hàng hoặc tên sản phẩm" })
    .fill(fixtures[3].lookup_code);
  await page
    .locator(".orders-search")
    .getByRole("button", { name: "Tìm kiếm" })
    .click();
  await expect(page.locator(".customer-order-card")).toHaveCount(1);
  await expect(page.locator(".customer-order-card")).toContainText(
    "Đã xác nhận",
  );
  checked(
    "Status, product-name and full order-code searches return matching orders with all items intact",
  );

  await page
    .getByRole("searchbox", { name: "Tìm theo mã đơn hàng hoặc tên sản phẩm" })
    .fill("Không tồn tại");
  await page
    .locator(".orders-search")
    .getByRole("button", { name: "Tìm kiếm" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Không tìm thấy đơn hàng" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Xem tất cả đơn hàng", exact: true })
    .click();
  await page.getByRole("link", { name: "Sau →", exact: true }).click();
  await expect(page.locator(".customer-order-card")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".customer-order-card")).toHaveCount(2);
  await page.getByRole("link", { name: "← Trước", exact: true }).click();
  await expect(page.locator(".customer-order-card")).toHaveCount(5);
  checked(
    "Search reset, pagination and reload preserve the expected URL state",
  );

  await page.locator(".customer-order-card").first().getByRole("link").click();
  await expect(page).toHaveURL(
    new RegExp(`/orders/${fixtures[0].lookup_code}`),
  );
  await expect(
    page.getByRole("heading", { name: "Chi tiết đơn hàng", level: 1 }),
  ).toBeVisible();
  await expect(page.locator(".order-status-panel")).toContainText(
    "Chờ xác nhận",
  );
  await expect(page.locator(".order-items-live > li")).toHaveCount(3);
  await page.screenshot({
    path: `${artifacts}/order-detail-1440.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${artifacts}/order-detail-390.png`,
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Đơn hàng của tôi", exact: true })
    .last()
    .click();
  await expect(page.locator(".customer-order-card")).toHaveCount(5);
  checked(
    "Clicking an order opens its existing detail page with a return link",
  );

  await page
    .getByRole("button", { name: "Tài khoản của Nguyễn Minh Anh" })
    .click();
  await expect(
    page
      .locator("#customer-menu")
      .getByRole("link", { name: "Đơn hàng của tôi" }),
  ).toBeVisible();
  checked("Signed-in account menu includes order history");
  assert.deepEqual(errors, []);
  await writeFile(
    `${artifacts}/results.json`,
    JSON.stringify({ checks, errors }, null, 2),
  );
} catch (error) {
  const lastPage = contexts[0]?.pages().at(-1);
  if (lastPage) {
    await lastPage.screenshot({
      path: `${artifacts}/failure.png`,
      fullPage: true,
    });
    console.error(
      "Browser failure:",
      lastPage.url(),
      await lastPage
        .locator("main")
        .textContent()
        .catch(() => ""),
    );
  }
  throw error;
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
  if (orderIds.length)
    await db.query("delete from public.orders where id=any($1::uuid[])", [
      orderIds,
    ]);
  await db.query("delete from public.products where id=$1", [fixtureProductId]);
  for (const id of userIds) success(await admin.auth.admin.deleteUser(id));
  await db.end();
}
