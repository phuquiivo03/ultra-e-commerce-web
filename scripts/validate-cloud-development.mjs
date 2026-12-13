import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";

const env = await cloudEnvironment();
assert.equal(env.MACHMO_ENV, "dev", "This smoke test writes temporary orders only to Cloud dev");
const base = process.env.SUPABASE_BROWSER_BASE_URL ?? "http://127.0.0.1:3130";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const db = await connectCloud(env);
const browser = await chromium.launch({
  headless: true,
  ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? { executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" } : {}),
});
const context = await browser.newContext();
const stranger = await browser.newContext();
const page = await context.newPage();
const errors = [], checks = [], orders = [];
const api = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
let sourcingIntent, sourcingRequest;
page.on("pageerror", error => errors.push(error.message));
const check = name => { checks.push(name); console.log(`PASS ${name}`); };
const post = (path, data = {}, client = context, origin = base) => client.request.post(`${base}${path}`, { data, headers: { Origin: origin } });
const before = (await db.query("select (select count(*) from public.orders)::int orders,(select sum(stock) from public.product_variants)::int stock")).rows[0];
try {
  const product = (await db.query(`select p.id,p.slug,p.discount_percent,c.slug category,v.id variant_id,v.stock,v.price::int price,v.min_order_qty
    from public.products p join public.categories c on c.id=p.category_id join public.product_variants v on v.product_id=p.id
    where p.status='active' and v.is_active and v.is_default and v.stock>=v.min_order_qty order by p.id limit 1`)).rows[0];
  assert.ok(product, "Dev needs a visible product with stock");
  for (const path of ["/", "/products", `/products/${product.category}/${product.slug}`, "/cart", "/checkout", "/login", "/sourcing"]) {
    const response = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200, path);
    assert.ok(!(await page.locator("body").innerText()).includes("Đã xảy ra lỗi"), path);
  }
  check("home, catalog, PDP, cart, checkout, Google login and sourcing render from Cloud dev");
  await page.goto(`${base}/products/${product.category}/${product.slug}`, { waitUntil: "domcontentloaded" });
  await page.locator(".pdp-page").waitFor();
  assert.ok((await page.locator(".pdp-page").count()) > 0);
  const image = (await db.query("select url from public.product_images where product_id=$1 order by sort_order,id limit 1", [product.id])).rows[0].url;
  assert.ok(image.startsWith(env.NEXT_PUBLIC_SUPABASE_URL));
  const optimized = await context.request.get(`${base}/_next/image?url=${encodeURIComponent(image)}&w=640&q=75`);
  assert.equal(optimized.status(), 200, "Image optimization failed");
  check("copied product image loads through Next.js image optimization from dev Storage");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/products`, { waitUntil: "domcontentloaded" });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  await mkdir("artifacts/database/ui", { recursive: true });
  await page.screenshot({ path: "artifacts/database/ui/cloud-dev-catalog-390.png", fullPage: true });
  check("mobile catalog renders without horizontal overflow");

  const settings = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } });
  assert.equal((await settings.json()).external.google, true);
  const authorization = new URL(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/authorize`);
  authorization.searchParams.set("provider", "google");
  authorization.searchParams.set("redirect_to", "http://localhost:3000/auth/callback");
  const oauth = await fetch(authorization, { redirect: "manual" });
  assert.equal(oauth.status, 302);
  assert.equal(new URL(oauth.headers.get("location")).hostname, "accounts.google.com");
  check("Google provider accepts authorization and redirects to Google");

  const resolved = await post("/api/cart/resolve", { ids: [product.variant_id] });
  assert.equal(resolved.status(), 200);
  assert.equal((await resolved.json()).products.length, 1);
  const init = await post("/api/checkout/context");
  assert.equal(init.status(), 200, await init.text());
  const config = await init.json();
  assert.equal(config.test, true);
  const shipping = config.shippingMethods.find(method => method.regions.includes("hcm"));
  assert.ok(shipping);
  const cookie = (await context.cookies()).find(cookie => cookie.name === "machmo_guest");
  assert.ok(cookie?.httpOnly);
  assert.equal(cookie.secure, false);
  assert.equal((await post("/api/checkout/context", {}, stranger, "https://example.invalid")).status(), 403);
  check("cart, shipping context, signed HttpOnly guest cookie and foreign origin rejection work");

  const tier = (await db.query("select price::int price from public.price_tiers where variant_id=$1 and min_qty<=$2 order by min_qty desc limit 1", [product.variant_id, product.min_order_qty])).rows[0];
  const expected = Math.round(((tier?.price ?? product.price) * (100 - product.discount_percent)) / 100) * product.min_order_qty + Number(shipping.fee);
  for (const paymentMethod of ["cod", ...(config.paymentMethods.includes("bank_transfer") ? ["bank_transfer"] : [])]) {
    const request = {
      idempotencyKey: randomUUID(), items: [{ variantId: product.variant_id, quantity: product.min_order_qty }],
      name: "Cloud dev smoke test", phone: "0901234567", email: "", address: "Địa chỉ kiểm thử", city: "hcm", ward: "Phường kiểm thử",
      shippingMethodId: shipping.id, paymentMethod, expectedTotal: expected,
    };
    const response = await post("/api/checkout", request);
    assert.equal(response.status(), 200, await response.text());
    const accepted = await response.json();
    orders.push(accepted.order.id);
    assert.equal(accepted.order.total, expected);
    assert.equal((await db.query("select stock from public.product_variants where id=$1", [product.variant_id])).rows[0].stock, product.stock - product.min_order_qty);
    const repeated = await post("/api/checkout", request);
    assert.equal(repeated.status(), 200);
    assert.equal((await repeated.json()).order.id, accepted.order.id);
    const isolated = await post("/api/orders/lookup", { code: accepted.order.code }, stranger);
    assert.equal(isolated.status(), 404);
    const own = await post("/api/orders/lookup", { code: accepted.order.code });
    assert.equal(own.status(), 200);
    for (let repeat = 0; repeat < 2; repeat++) {
      const cancelled = await post("/api/orders/cancel", { code: accepted.order.code });
      assert.equal(cancelled.status(), 200, await cancelled.text());
    }
    assert.equal((await db.query("select stock from public.product_variants where id=$1", [product.variant_id])).rows[0].stock, product.stock);
    check(`${paymentMethod}: trusted checkout total, retry, ownership, cancellation and exact stock restoration`);
  }
  const begin = await post("/api/sourcing", {
    action: "begin", key: randomUUID(), imageCount: 1,
    values: { product_name: "STM32H743VIT6", description: "Cloud dev smoke fixture", reference_url: "", quantity: 2, estimated_budget: null,
      additional_requirements: "", customer_name: "Cloud dev smoke test", customer_phone: "0901234567", customer_email: "", source: "direct", search_query: "" },
  });
  assert.equal(begin.status(), 200, await begin.text());
  const intent = await begin.json();
  sourcingIntent = intent.id;
  const imageId = randomUUID();
  const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const upload = await context.request.put(`${base}/api/sourcing/uploads`, { data: png, headers: {
    Origin: base, "Content-Type": "image/png", "X-Sourcing-Intent": intent.id, "X-Sourcing-Image": imageId, "X-File-Name": "dev-smoke.png",
  } });
  assert.equal(upload.status(), 200, await upload.text());
  const finalize = await post("/api/sourcing", { action: "finalize", intent: intent.id, hash: intent.hash, images: [imageId] });
  assert.equal(finalize.status(), 200, await finalize.text());
  sourcingRequest = (await finalize.json()).requestId;
  assert.ok(sourcingRequest);
  const ownImage = await context.request.get(`${base}/api/sourcing/images/${imageId}`, { maxRedirects: 0 });
  assert.equal(ownImage.status(), 307);
  assert.ok(ownImage.headers().location.startsWith(env.NEXT_PUBLIC_SUPABASE_URL));
  assert.equal((await stranger.request.get(`${base}/api/sourcing/images/${imageId}`, { maxRedirects: 0 })).status(), 404);
  check("sourcing submission, private image upload, finalize and owner-only image access work");
  assert.deepEqual(errors, []);
  check("no browser runtime errors");
} finally {
  // Restore stock through the actual RPC before removing only our test orders.
  try {
    if (sourcingIntent) {
      const files = await api.storage.from("sourcing-request-images").list(sourcingIntent);
      if (files.error) throw Error("Cannot list temporary sourcing uploads for cleanup");
      if (files.data.length) {
        const removed = await api.storage.from("sourcing-request-images").remove(files.data.map(file => `${sourcingIntent}/${file.name}`));
        if (removed.error) throw Error("Temporary sourcing image cleanup failed");
      }
      if (!sourcingRequest) sourcingRequest = (await db.query("select request_id from public.sourcing_upload_intents where id=$1", [sourcingIntent])).rows[0]?.request_id;
      await db.query("begin");
      await db.query("delete from public.sourcing_request_images where intent_id=$1", [sourcingIntent]);
      for (const table of ["sourcing_request_notes", "sourcing_request_activity", "sourcing_notification_events"])
        await db.query(`delete from public.${table} where request_id=$1`, [sourcingRequest ?? null]);
      await db.query("delete from public.sourcing_upload_intents where id=$1", [sourcingIntent]);
      if (sourcingRequest) await db.query("delete from public.sourcing_requests where id=$1", [sourcingRequest]);
      await db.query("commit");
    }
    for (const id of orders) {
      const order = (await db.query("select lookup_code,user_id,guest_session_hash,inventory_status from public.orders where id=$1", [id])).rows[0];
      if (order?.inventory_status === "deducted") await db.query("select public.cancel_order($1,$2,$3,null)", [order.lookup_code, order.user_id, order.guest_session_hash]);
      await db.query("begin");
      await db.query("delete from private.checkout_requests where order_id=$1", [id]);
      for (const table of ["order_email_outbox", "order_shipments", "order_payment_confirmations", "order_notes", "order_activity_logs"])
        await db.query(`delete from public.${table} where order_id=$1`, [id]);
      await db.query("delete from public.orders where id=$1", [id]);
      await db.query("commit");
    }
    const after = (await db.query("select (select count(*) from public.orders)::int orders,(select sum(stock) from public.product_variants)::int stock")).rows[0];
    assert.deepEqual(after, before, "Temporary order cleanup must preserve orders and total stock");
  } finally {
    await db.query("rollback").catch(() => {});
    await db.end();
    await browser.close();
  }
}
await writeFile("artifacts/database/cloud-dev-browser.json", JSON.stringify({ project: env.SUPABASE_EXPECTED_PROJECT_REF, checks, errors, cleaned: true }, null, 2) + "\n");
