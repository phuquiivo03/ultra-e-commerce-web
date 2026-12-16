// Isolated component + production route-handler harness backed by real local
// PostgreSQL RPCs. Next routing/image and verified-session transport are adapted;
// this does not claim a hosted Supabase Auth end-to-end test.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { build } from "esbuild";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import pg from "pg";
import { loadLocalTypeScript } from "../tests/load-typescript.mjs";
import { loadServer } from "../tests/admin-orders/load-server.mjs";
const url =
  process.env.MACHMO_TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:56322/postgres";
const address = new URL(url);
if (
  !["127.0.0.1", "localhost"].includes(address.hostname) ||
  !["56322", "56332"].includes(address.port)
)
  throw Error("Only the isolated local database is allowed");
const db = new pg.Pool({ connectionString: url });
const state = new AsyncLocalStorage();
const ids = Object.fromEntries(
  [
    "admin",
    "manager",
    "reader",
    "customer",
    "category",
    "product",
    "variant",
    "shipping",
    "role",
  ].map((k) => [k, randomUUID()]),
);
const marker = `oms-ui-${ids.product}`;
const scope = createHash("sha256").update(marker).digest("hex");
const { permissions } = loadLocalTypeScript("src/lib/auth/permissions.ts");
const { parseOrderFilters, orderFilterQuery } = loadLocalTypeScript(
  "src/lib/admin/orders/model.ts",
);
const rpcSQL = {
  has_permission: ["select public.has_permission($1) result", ["p_permission"]],
  admin_order_list: [
    "select public.admin_order_list($1::jsonb,$2) result",
    ["p_filters", "p_search"],
  ],
  admin_submit_order_packing: [
    "select public.admin_submit_order_packing($1,$2,$3::jsonb) result",
    ["p_id", "p_version", "p_checks"],
  ],
  admin_order_operations: [
    "select public.admin_order_operations($1,$2,$3,$4::jsonb) result",
    ["p_id", "p_version", "p_action", "p_payload"],
  ],
  admin_order_p1: [
    "select public.admin_order_p1($1,$2) result",
    ["p_id", "p_offset"],
  ],
  admin_bulk_order_item: [
    "select public.admin_bulk_order_item($1,$2,$3) result",
    ["p_id", "p_version", "p_action"],
  ],
  admin_order_documents: [
    "select public.admin_order_documents($1,$2) result",
    ["p_ids", "p_kind"],
  ],
  admin_order_detail: ["select public.admin_order_detail($1) result", ["p_id"]],
  admin_order_history: [
    "select public.admin_order_history($1,$2,$3) result",
    ["p_id", "p_kind", "p_offset"],
  ],
  admin_mutate_order: [
    "select public.admin_mutate_order($1,$2,$3,$4::jsonb) result",
    ["p_id", "p_version", "p_action", "p_payload"],
  ],
};
class AuthorizationError extends Error {
  constructor(status) {
    super("FORBIDDEN");
    this.status = status;
  }
}
const client = {
  rpc: async (name, args) => {
    const sql = rpcSQL[name];
    assert.ok(sql, "Only known RPCs may run");
    const current = state.getStore();
    await current.db.query("savepoint rpc_call");
    try {
      return {
        data: (
          await current.db.query(
            sql[0],
            sql[1].map((k) =>
              k === "p_ids"
                ? args[k]
                : typeof args[k] === "object"
                  ? JSON.stringify(args[k])
                  : args[k],
            ),
          )
        ).rows[0].result,
        error: null,
      };
    } catch (error) {
      await current.db.query("rollback to savepoint rpc_call");
      return {
        data: null,
        error: { code: error.code, message: error.message },
      };
    }
  },
};
const context = async () => {
  const current = state.getStore();
  if (!current.user) throw new AuthorizationError(401);
  for (const permission of ["admin.access", "orders.read"]) {
    const r = await client.rpc("has_permission", { p_permission: permission });
    if (r.error || !r.data) throw new AuthorizationError(403);
  }
  return { user: { id: current.user }, client };
};
let origin;
const security = loadServer(
  "src/lib/server/security.ts",
  {
    "next/headers": {},
    "@/lib/auth/authorization": { AuthorizationError },
    "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
    "./runtime-policy": loadLocalTypeScript("src/lib/server/runtime-policy.ts"),
  },
  { MACHMO_ENV: "local" },
);
const { POST } = loadServer("src/app/api/admin/orders/route.ts", {
  "next/server": { NextResponse: { json: Response.json } },
  "next/cache": { revalidatePath: () => {} },
  "@/lib/admin/orders/queries": {
    orderContext: context,
    getOrderList: async (_context, filters, search) => {
      const r = await client.rpc("admin_order_list", {
        p_filters: filters,
        p_search: search,
      });
      if (r.error) throw Error("Không thể tải danh sách đơn hàng.");
      return r.data;
    },
  },
  "@/lib/admin/orders/model": loadLocalTypeScript(
    "src/lib/admin/orders/model.ts",
  ),
  "@/lib/admin/orders/operations": loadLocalTypeScript(
    "src/lib/admin/orders/operations.ts",
  ),
  "@/lib/admin/orders/bulk": loadLocalTypeScript(
    "src/lib/admin/orders/bulk.ts",
  ),
  "@/lib/server/security": security,
});
const checks = [];
const checked = (name) => {
  checks.push(name);
  console.log(`PASS ${name}`);
};
let browser, server;
const consoleErrors = [];
try {
  await db.query("begin");
  for (const name of ["admin", "manager", "reader", "customer"])
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      ids[name],
      `${marker}-${name}@example.invalid`,
    ]);
  for (const [name, role] of [
    ["admin", "admin"],
    ["manager", "order_manager"],
  ])
    await db.query(
      "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name=$2",
      [ids[name], role],
    );
  await db.query("insert into public.roles(id,name) values($1,$2)", [
    ids.role,
    `oms_ui_${ids.role.replaceAll("-", "")}`,
  ]);
  await db.query(
    "insert into public.role_permissions(role_id,permission_id) select $1,id from public.permissions where name in ('admin.access','orders.read')",
    [ids.role],
  );
  await db.query(
    "insert into public.user_roles(user_id,role_id) values($1,$2)",
    [ids.reader, ids.role],
  );
  await db.query(
    "insert into public.categories(id,slug,name) values($1,$2,$2)",
    [ids.category, marker],
  );
  await db.query(
    "insert into public.products(id,slug,sku,name,category_id,status,is_genuine,data_verified) values($1,$2,$2,$3,$4,'active',null,true)",
    [
      ids.product,
      marker,
      `Bộ linh kiện có tên rất dài ${"mạch điện tử ".repeat(20)}`,
      ids.category,
    ],
  );
  await db.query(
    "insert into public.product_variants(id,product_id,name,sku,price,stock,is_default) values($1,$2,'Mặc định',$3,1000,10000,true)",
    [ids.variant, ids.product, marker],
  );
  await db.query(
    "insert into public.shipping_methods(id,code,name,fee,is_active,is_test,regions) values($1,$2,'Giao hàng thử nghiệm',25000,true,true,array['test'])",
    [ids.shipping, marker],
  );
  const orders = [];
  for (let index = 0; index < 24; index++) {
    const request = {
      idempotencyKey: randomUUID(),
      items: [{ variantId: ids.variant, quantity: 2 }],
      name: index === 0 ? "Khách hàng cần xác nhận" : "Khách kiểm thử",
      phone: "0901234567",
      email: "oms-ui@example.invalid",
      address: "Địa chỉ dài ".repeat(38),
      city: "test",
      ward: "Phường kiểm thử",
      note: "Ghi chú của khách",
      shippingMethodId: ids.shipping,
      paymentMethod: index === 1 ? "bank_transfer" : "cod",
      expectedTotal: 27000,
    };
    const params = [JSON.stringify(request), scope];
    // Seed historical COD for the admin fulfillment scenario.
    const placement = request.paymentMethod === "cod"
      ? await db.query(
          "select private.create_order_before_vietqr($1::jsonb,null,$2,$2,true) result",
          params,
        )
      : await db.query(
          "select public.create_order($1::jsonb,null,$2,$2,true,$3::jsonb) result",
          [...params, JSON.stringify({
            bankBin: "970418",
            bankName: "BIDV",
            accountNumber: "7110428482",
            accountName: "TEST ACCOUNT ONLY",
            zaloUrl: "https://zalo.me/test-fixture",
          })],
        );
    const o = placement.rows[0].result;
    orders.push(o);
    await db.query(
      "update public.orders set created_at=now()-make_interval(secs=>$2::int) where id=$1",
      [o.id, index],
    );
  }
  await db.query("commit");
  const bundle = await build({
    entryPoints: ["tests/admin-orders/browser-entry.tsx"],
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    alias: {
      "next/navigation": resolve("tests/admin-orders/next-navigation.ts"),
      "next/link": resolve("tests/admin-orders/next-link.tsx"),
      "next/image": resolve("tests/admin-orders/next-image.tsx"),
    },
    define: { "process.env.NODE_ENV": '"development"' },
  });
  const css = (
    await Promise.all(
      [
        "src/app/globals.css",
        "src/app/admin/admin.css",
        "src/app/admin/orders/orders.css",
      ].map((f) => readFile(f, "utf8")),
    )
  ).join("\n");
  server = createServer(async (req, res) => {
    const parsed = new URL(req.url, origin);
    if (parsed.pathname === "/bundle.js") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      res.end(bundle.outputFiles[0].text);
      return;
    }
    if (parsed.pathname === "/styles.css") {
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
      res.end(css);
      return;
    }
    if (!["/api/admin/orders", "/test/data"].includes(parsed.pathname)) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        '<!doctype html><html lang="vi"><head><title>Kiểm thử đơn hàng</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/styles.css"></head><body><main id="root" class="admin-main"></main><script src="/bundle.js"></script></body></html>',
      );
      return;
    }
    const connection = await db.connect();
    try {
      await connection.query("begin");
      await connection.query("set local role authenticated");
      const user = ids[req.headers["x-oms-test-actor"]] ?? null;
      await connection.query(
        "select set_config('request.jwt.claim.sub',$1,true)",
        [user ?? ""],
      );
      await state.run({ db: connection, user }, async () => {
        if (parsed.pathname === "/test/data") {
          await context();
          const path = new URL(parsed.searchParams.get("path"), origin);
          const filters = parseOrderFilters(
            Object.fromEntries(path.searchParams),
          );
          const capabilities = {};
          for (const permission of permissions.filter((p) =>
            p.startsWith("orders."),
          ))
            capabilities[permission] =
              (await client.rpc("has_permission", { p_permission: permission }))
                .data === true;
          const id = path.pathname.match(
            /^\/admin\/orders\/([a-f0-9-]+)$/,
          )?.[1];
          const docMatch = path.pathname.match(
            /^\/admin\/orders\/([a-f0-9-]+)\/(print|packing-slip)$/,
          );
          const documentKind = docMatch
            ? docMatch[2] === "print"
              ? "order"
              : "packing"
            : path.pathname.endsWith("/picking-list")
              ? "picking"
              : path.pathname.endsWith("/packing-slips")
                ? "packing"
                : null;
          const documents = documentKind
            ? (
                await client.rpc("admin_order_documents", {
                  p_ids: docMatch
                    ? [docMatch[1]]
                    : (path.searchParams.get("ids") ?? "").split(","),
                  p_kind: documentKind,
                })
              ).data
            : null;
          const order = id
            ? (await client.rpc("admin_order_detail", { p_id: id })).data
            : null;
          const initial = (
            await client.rpc("admin_order_list", {
              p_filters: filters,
              p_search: "",
            })
          ).data;
          res.writeHead(200, {
            "Content-Type": "application/json",
            "Cache-Control": "private,no-store",
          });
          res.end(
            JSON.stringify({
              filters,
              documentKind,
              documents,
              capabilities,
              order,
              operations: id
                ? (
                    await client.rpc("admin_order_p1", {
                      p_id: id,
                      p_offset: 0,
                    })
                  ).data
                : null,
              initial,
              backQuery: orderFilterQuery(filters),
            }),
          );
        } else {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const request = new Request(parsed, {
            method: "POST",
            headers: req.headers,
            body: Buffer.concat(chunks),
          });
          const response = await POST(request);
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        }
      });
      await connection.query("commit");
    } catch {
      await connection.query("rollback");
      if (!res.headersSent) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Không thể hoàn tất kiểm thử." }));
      }
    } finally {
      connection.release();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const api = (body, who = "admin", headers = {}) =>
    fetch(`${origin}/api/admin/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-OMS-Test-Actor": who,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await api({ action: "list", filters: {}, search: "" }, "")).status,
    401,
  );
  assert.equal(
    (await api({ action: "list", filters: {}, search: "" }, "customer")).status,
    403,
  );
  assert.equal(
    (
      await api({ action: "list", filters: {}, search: "" }, "admin", {
        Origin: "https://outside.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await api({ action: "list", filters: {}, search: "" }, "admin", {
        "Content-Type": "text/plain",
      })
    ).status,
    415,
  );
  assert.equal(
    (await api({ action: "list", filters: {}, search: "x".repeat(161) }))
      .status,
    400,
  );
  assert.equal(
    (
      await api(
        {
          action: "cancel",
          id: orders[0].id,
          version: 0,
          payload: { reason: "Không được phép" },
        },
        "reader",
      )
    ).status,
    403,
  );
  const response = await api({
    action: "list",
    filters: {},
    search: "0901234567",
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  checked(
    "production POST handler: anonymous/customer denial, origin, content type, private cache and action authorization",
  );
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
  const browserContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    extraHTTPHeaders: { "X-OMS-Test-Actor": "admin" },
  });
  const page = await browserContext.newPage();
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  await page.goto(`${origin}/admin/orders`);
  await expect(
    page.getByRole("heading", { name: "Quản lý đơn hàng" }),
  ).toBeVisible();
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(20);
  await page.getByRole("button", { name: "Trang sau" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(4);
  await page.getByRole("combobox", { name: "Số dòng" }).selectOption("50");
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(24);
  checked("list server pagination and supported page size changes");
  const allSelection = page.getByRole("checkbox", {
    name: "Chọn tất cả đơn hàng trên trang hiện tại",
  });
  await page.locator(".oms-selection-cell input").first().check();
  await expect(allSelection).toHaveJSProperty("indeterminate", true);
  await allSelection.check();
  await expect(
    page.getByRole("region", { name: "Thao tác đơn hàng đã chọn" }),
  ).toContainText("24 đơn");
  await page
    .getByRole("button", { name: "Xác nhận đơn hàng", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("23 đủ điều kiện");
  await expect(page.getByRole("dialog")).toContainText("1 không đủ điều kiện");
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("combobox", { name: "Sắp xếp" }).selectOption("oldest");
  await expect(
    page.getByRole("region", { name: "Thao tác đơn hàng đã chọn" }),
  ).toHaveCount(0);
  await page.getByRole("combobox", { name: "Sắp xếp" }).selectOption("newest");
  checked(
    "P1 selection is page-scoped, indeterminate and cleared by sorting; mixed-status action requires confirmation",
  );
  const search = page.getByRole("searchbox");
  await search.fill("0901234567");
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(24);
  assert.ok(!page.url().includes("0901234567"));
  await search.fill("Không có kết quả như thế này");
  await expect(
    page.getByText("Không có đơn hàng phù hợp.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Xóa bộ lọc", exact: true })
    .first()
    .click();
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(20);
  await page
    .getByRole("combobox", { name: "Phương thức thanh toán", exact: true })
    .selectOption("bank_transfer");
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Bỏ bộ lọc Chuyển khoản ngân hàng (VietQR)" })
    .click();
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(20);
  await page.getByRole("combobox", { name: "Sắp xếp" }).selectOption("oldest");
  await expect(page).toHaveURL(/sort=oldest/);
  checked(
    "private search, empty results, filter removal and sorting update the interface and URL",
  );
  await page.goto(
    `${origin}/admin/orders/${orders[0].id}?status=new&page=2&pageSize=20&sort=newest`,
  );
  await expect(
    page.getByRole("heading", { name: "Tiến trình đơn hàng" }),
  ).toBeVisible();
  await expect(page.getByText("Mặc định", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Xác nhận đơn hàng", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Bắt đầu đóng gói", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Bắt đầu đóng gói", exact: true })
    .click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Bàn giao vận chuyển", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("heading", { name: "Kiểm hàng và đóng gói" }),
  ).toBeVisible();
  const packingWrites = [];
  const recordPackingWrite = (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/admin/orders"
    ) {
      const body = request.postDataJSON();
      if (
        [
          "packing_submit",
          "check",
          "discrepancy",
          "resolve",
          "packed",
        ].includes(body.action)
      )
        packingWrites.push(body.action);
    }
  };
  page.on("request", recordPackingWrite);
  const finishPacking = page.getByRole("button", {
    name: "Hoàn tất đóng gói",
    exact: true,
  });
  const quantity = page.getByRole("spinbutton", { name: /Số lượng kiểm tra/ });
  await expect(finishPacking).toBeEnabled();
  await quantity.fill("1");
  await expect(page.getByRole("alert")).toHaveCount(0);
  assert.deepEqual(packingWrites, []);
  await finishPacking.click();
  await expect(page.getByRole("alert")).toContainText("thiếu 1 sản phẩm");
  assert.deepEqual(packingWrites, ["packing_submit"]);
  await page.reload();
  await expect(quantity).toHaveValue("1");
  await page.getByRole("button", { name: "Đủ hàng", exact: true }).click();
  await expect(quantity).toHaveValue("2");
  await page.reload();
  await expect(quantity).toHaveValue("1");
  await page.getByRole("button", { name: "Đủ hàng", exact: true }).click();
  await page
    .getByRole("button", { name: "Báo thiếu hàng", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Ghi chú giải thích" })
    .fill("Cần kiểm tra linh kiện");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  assert.deepEqual(packingWrites, ["packing_submit"]);
  await expect(finishPacking).toBeEnabled();
  await finishPacking.click();
  await expect(page.getByRole("alert")).toContainText("chưa giải quyết");
  assert.deepEqual(packingWrites, ["packing_submit", "packing_submit"]);
  await page
    .getByRole("button", { name: "Giải quyết sai lệch", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Ghi chú giải thích" })
    .fill("Đã kiểm lại đủ số lượng");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  assert.deepEqual(packingWrites, ["packing_submit", "packing_submit"]);
  await finishPacking.click();
  await expect(
    page.getByRole("button", { name: "Bàn giao vận chuyển", exact: true }),
  ).toBeEnabled();
  assert.deepEqual(packingWrites, [
    "packing_submit",
    "packing_submit",
    "packing_submit",
  ]);
  page.off("request", recordPackingWrite);
  checked(
    "Packing edits make no requests; completion saves once, reports shortages/discrepancies and then unlocks handover",
  );
  await page
    .getByRole("button", { name: "Bàn giao vận chuyển", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("xác nhận thủ công");
  await page
    .getByLabel("Đơn vị vận chuyển", { exact: true })
    .fill("Viettel Post");
  await page
    .getByRole("textbox", { name: "Mã vận đơn", exact: true })
    .fill("UI-TRACK-001");
  await page
    .getByRole("textbox", { name: "Liên kết theo dõi HTTPS", exact: false })
    .fill("https://viettelpost.vn/tra-cuu");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Xác nhận đã giao", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Xác nhận đã giao", exact: true })
    .click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Xác nhận đã thu COD", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Xác nhận đã thu COD", exact: true })
    .click();
  await page
    .getByRole("spinbutton", { name: "Số tiền thực nhận" })
    .fill("27000");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Xác nhận đã nhận tiền", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Thông tin thanh toán" }).locator(".."),
  ).toContainText("Số tiền đã xác nhận");
  checked(
    "detail fulfillment dialogs process COD through delivery and separate explicit collection",
  );
  await page
    .getByRole("textbox", { name: "Nội dung ghi chú" })
    .fill("<script>window.bad=true</script>");
  await page.getByRole("button", { name: "Thêm ghi chú", exact: true }).click();
  await expect(
    page.getByText("<script>window.bad=true</script>", { exact: true }),
  ).toBeVisible();
  assert.equal(await page.evaluate(() => window.bad), undefined);
  await page.getByRole("link", { name: "Quay lại danh sách đơn hàng" }).click();
  await expect(page).toHaveURL(/status=new.*page=2/);
  await page.goto(`${origin}/admin/orders/${orders[1].id}`);
  await expect(
    page.getByRole("button", {
      name: "Xác nhận thanh toán & đơn hàng",
      exact: true,
    }),
  ).toBeEnabled();
  await page
    .getByRole("button", {
      name: "Xác nhận thanh toán & đơn hàng",
      exact: true,
    })
    .click();
  await page
    .getByRole("spinbutton", { name: "Số tiền thực nhận" })
    .fill("26999");
  await page
    .getByRole("textbox", { name: "Mã giao dịch ngân hàng" })
    .fill(`UI-${ids.product}`);
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Xác nhận đã nhận tiền", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("bằng đúng tổng đơn");
  await page
    .getByRole("spinbutton", { name: "Số tiền thực nhận" })
    .fill("27000");
  await page
    .getByRole("button", { name: "Xác nhận đã nhận tiền", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Bắt đầu đóng gói", exact: true }),
  ).toBeEnabled();
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.order_email_outbox where order_id=$1 and email_type='confirmed'",
        [orders[1].id],
      )
    ).rows[0].n,
    1,
  );
  checked(
    "escaped private notes, preserved return filters and bank amount-mismatch recovery",
  );
  await page.goto(`${origin}/admin/orders/${orders[2].id}`);
  await page.getByRole("button", { name: "Hủy đơn hàng", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Lý do hủy đơn hàng" })
    .fill("Khách đổi kế hoạch");
  await page.getByRole("button", { name: "Giữ đơn hàng" }).click();
  await expect(
    page.getByRole("button", { name: "Hủy đơn hàng", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hủy đơn hàng", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Lý do hủy đơn hàng" })
    .fill("Khách đổi kế hoạch");
  await page.getByRole("button", { name: "Xác nhận hủy", exact: true }).click();
  await expect(
    page.getByText("Đơn hàng đã hủy", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Khách đổi kế hoạch", { exact: true }).first(),
  ).toBeVisible();
  checked(
    "cancellation dialog can keep the order or commit cancellation with reason",
  );
  await page.goto(`${origin}/admin/orders`);
  await page.getByRole("button", { name: /^Đã hủy \(/ }).click();
  await expect(page).toHaveURL(/status=cancelled/);
  await expect(page.locator(".oms-table tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: /^Đơn hàng hôm nay/ }).click();
  await expect(page).toHaveURL(/metric=created_today/);
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await browserContext.setExtraHTTPHeaders({ "X-OMS-Test-Actor": "customer" });
  await page.getByRole("searchbox").fill("Lỗi quyền truy cập");
  await expect(page.getByRole("alert")).toContainText("không có quyền");
  await browserContext.setExtraHTTPHeaders({ "X-OMS-Test-Actor": "admin" });
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(
    page.getByText("Không có đơn hàng phù hợp.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Xóa bộ lọc", exact: true })
    .first()
    .click();
  await page.goto(`${origin}/admin/orders/${orders[3].id}`);
  await page
    .getByRole("button", { name: "Xác nhận đơn hàng", exact: true })
    .click();
  assert.equal(
    (
      await api({
        action: "confirm",
        id: orders[3].id,
        version: 0,
        payload: {},
      })
    ).status,
    200,
  );
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("vừa thay đổi");
  await page.getByRole("button", { name: "Tải lại dữ liệu đơn hàng" }).click();
  await expect(
    page.getByRole("button", { name: "Bắt đầu đóng gói", exact: true }),
  ).toBeEnabled();
  checked(
    "status tabs, statistic shortcuts, private request errors and stale mutation recovery",
  );
  await page.goto(`${origin}/admin/orders`);
  const bulkRow = page
    .locator(".oms-table tbody tr")
    .filter({ has: page.locator(`a[href^="/admin/orders/${orders[4].id}?"]`) });
  await bulkRow.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Xác nhận đơn hàng", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Xác nhận 1 đơn", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("1 thành công");
  await page.getByRole("button", { name: "Đã hiểu", exact: true }).click();
  await page.goto(`${origin}/admin/orders/${orders[4].id}`);
  await expect(
    page.getByRole("button", { name: "Bắt đầu đóng gói", exact: true }),
  ).toBeEnabled();
  await page.goto(`${origin}/admin/orders/picking-list?ids=${orders[4].id}`);
  await expect(
    page.getByRole("heading", { name: "Phiếu lấy hàng", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".oms-document table")).toContainText(
    orders[4].code,
  );
  await page.goto(`${origin}/admin/orders/${orders[4].id}/packing-slip`);
  await expect(
    page.getByRole("heading", { name: "Phiếu đóng gói", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".oms-document")).not.toContainText(
    "Tổng đơn hàng",
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "In tài liệu" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.goto(`${origin}/admin/orders/${orders[3].id}`);
  checked(
    "P1 bulk result refreshes actual order state; picking allocations and packing-slip print controls are correct",
  );
  const detailAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    detailAccessibility.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.length,
    })),
    [],
  );
  checked("detail forms and processing controls pass axe WCAG A/AA checks");
  await mkdir("artifacts/admin-orders", { recursive: true });
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 900, height: 1000 },
    { width: 375, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${origin}/admin/orders/${orders[0].id}`);
    await expect(
      page.getByRole("heading", { name: "Sản phẩm đã mua", exact: false }),
    ).toBeVisible();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      "Detail overflow",
    );
    await page.screenshot({
      path: `artifacts/admin-orders/detail-${viewport.width}.png`,
      fullPage: true,
    });
    await page.goto(`${origin}/admin/orders`);
    await expect(
      page.getByRole("heading", { name: "Quản lý đơn hàng" }),
    ).toBeVisible();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      "List overflow",
    );
    await page.screenshot({
      path: `artifacts/admin-orders/list-${viewport.width}.png`,
      fullPage: true,
    });
  }
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    accessibility.violations.map((v) => ({ id: v.id, nodes: v.nodes.length })),
    [],
  );
  checked(
    "desktop/tablet/mobile long content stays within the page; list passes axe WCAG A/AA checks",
  );
  const reader = await browser.newPage({
    extraHTTPHeaders: { "X-OMS-Test-Actor": "reader" },
  });
  await reader.goto(`${origin}/admin/orders/${orders[3].id}`);
  await expect(
    reader.getByRole("heading", { name: "Thông tin khách hàng" }),
  ).toBeVisible();
  await expect(
    reader.getByRole("button", { name: "Xác nhận đơn hàng", exact: true }),
  ).toHaveCount(0);
  await expect(
    reader.getByRole("heading", { name: "Ghi chú nội bộ" }),
  ).toHaveCount(0);
  await expect(
    reader.getByRole("heading", { name: "Lịch sử hoạt động" }),
  ).toHaveCount(0);
  checked(
    "read-only staff sees details without mutation, note or activity controls",
  );
  assert.deepEqual(consoleErrors, []);
  await writeFile(
    "artifacts/admin-orders/results.json",
    JSON.stringify(
      {
        passed: checks.length,
        checks,
        transport:
          "test-adapted session and Next navigation; real PostgreSQL RPCs",
        consoleErrors,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Passed ${checks.length} OMS UI/HTTP checks.`);
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.query("rollback").catch(() => {});
  await db.query(
    "delete from public.order_item_packing_checks where order_item_id in (select id from public.order_items where product_id=$1)",
    [ids.product],
  );
  for (const table of [
    "order_email_outbox",
    "order_shipments",
    "order_notes",
    "order_payment_confirmations",
    "order_activity_logs",
  ])
    await db.query(
      `delete from public.${table} where order_id in(select order_id from public.order_items where product_id=$1)`,
      [ids.product],
    );
  await db.query(
    "delete from private.checkout_requests where order_id in(select order_id from public.order_items where product_id=$1)",
    [ids.product],
  );
  await db.query(
    "delete from public.orders where id in(select order_id from public.order_items where product_id=$1)",
    [ids.product],
  );
  await db.query("delete from public.products where id=$1", [ids.product]);
  await db.query("delete from public.categories where id=$1", [ids.category]);
  await db.query("delete from public.shipping_methods where id=$1", [
    ids.shipping,
  ]);
  await db.query("delete from auth.users where id=any($1::uuid[])", [
    [ids.admin, ids.manager, ids.reader, ids.customer],
  ]);
  await db.query("delete from public.roles where id=$1", [ids.role]);
  await db.end();
}
