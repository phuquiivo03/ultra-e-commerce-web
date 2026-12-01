import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { request as playwrightRequest } from "@playwright/test";
import pg from "pg";
const env = Object.fromEntries(
  (await readFile(".env.local", "utf8"))
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
if (
  env.MACHMO_ENV !== "local" ||
  new URL(env.NEXT_PUBLIC_SUPABASE_URL).port !== "56321"
)
  throw Error("Auth integration tests are local only");
const base = process.env.SUPABASE_BROWSER_BASE_URL ?? "http://127.0.0.1:3117";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname))
  throw Error("Only local HTTP tests are allowed");
const admin = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const db = new pg.Client({
  connectionString: "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
});
await db.connect();
const sessions = new Map();
const users = [],
  contexts = [],
  orders = [],
  checks = [];

async function actor(trusted = false) {
  const password = randomBytes(32).toString("base64url");
  const email = `machmo-test-${randomUUID()}@example.invalid`;
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role: "admin" },
    app_metadata: trusted ? { role: "admin" } : {},
  });
  if (result.error)
    throw Error(`Local test identity creation failed: ${result.error.message}`);
  users.push(result.data.user.id);
  const jar = [];
  const client = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { cookies: { getAll: () => jar, setAll: (values) => jar.push(...values) } },
  );
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error)
    throw Error(`Local test sign-in failed: ${session.error.message}`);
  sessions.set(result.data.user.id, session.data.session.access_token);
  const cookie = jar.map(({ name, value }) => `${name}=${value}`).join("; ");
  const http = await playwrightRequest.newContext({
    baseURL: base,
    extraHTTPHeaders: { Origin: base, Cookie: cookie },
  });
  contexts.push(http);
  return { id: result.data.user.id, http, client };
}
try {
  const [a, b, trusted] = await Promise.all([actor(), actor(), actor(true)]);
  const product = (
    await db.query(
      "select p.id product_id,v.id variant_id,v.price from public.products p join public.product_variants v on v.product_id=p.id where p.slug='hc-sr04' and v.is_active limit 1",
    )
  ).rows[0];
  const denied = await a.http.post("/api/admin/products/publish", {
    data: { productId: product.product_id },
  });
  assert.equal(denied.status(), 403);
  checks.push("user_metadata admin claim cannot authorize admin publishing");
  const gated = await trusted.http.post("/api/admin/products/publish", {
    data: { productId: product.product_id },
  });
  assert.equal(gated.status(), 409, await gated.text());
  checks.push(
    "fresh app_metadata admin recognized; unverified data cannot publish",
  );
  const favorite = await a.http.post("/api/favorites", {
    data: { productId: product.product_id, userId: b.id },
  });
  assert.equal(favorite.status(), 200);
  assert.equal(
    (await (await a.http.get("/api/favorites")).json()).products.length,
    1,
  );
  assert.equal(
    (await (await b.http.get("/api/favorites")).json()).products.length,
    0,
  );
  checks.push("favorites use verified identity and isolate users A/B");
  const review = await a.http.post("/api/reviews", {
    data: {
      productId: product.product_id,
      rating: 5,
      comment: "Local HTTP integration test",
      user_id: b.id,
      is_approved: true,
    },
  });
  assert.equal(review.status(), 200);
  const moderation = (
    await db.query(
      "select user_id,is_approved from public.reviews where product_id=$1 and user_id=$2",
      [product.product_id, a.id],
    )
  ).rows[0];
  assert.equal(moderation.user_id, a.id);
  assert.equal(moderation.is_approved, false);
  checks.push(
    "review endpoint ignores user_id/approval injection and queues moderation",
  );
  const context = await a.http.post("/api/checkout/context", { data: {} });
  assert.equal(context.status(), 200);
  const shipping = (await context.json()).shippingMethods.find(
    (s) => s.code === "standard",
  );
  assert.ok(shipping);
  const body = {
    idempotencyKey: randomUUID(),
    items: [{ variantId: product.variant_id, quantity: 1 }],
    name: "Local authenticated HTTP test",
    phone: "0900000000",
    email: "",
    city: "hcm",
    ward: "Test ward",
    address: "Local test only address",
    note: "",
    shippingMethodId: shipping.id,
    paymentMethod: "cod",
    expectedTotal: Number(product.price) + Number(shipping.fee),
    userId: b.id,
    p_actor_user: b.id,
  };
  const created = await a.http.post("/api/checkout", { data: body });
  const response = await created.json();
  assert.equal(created.status(), 200, JSON.stringify(response));
  orders.push(response.order.id);
  assert.equal(response.accessProof, null);
  assert.equal(
    (
      await db.query("select user_id from public.orders where id=$1", [
        response.order.id,
      ])
    ).rows[0].user_id,
    a.id,
  );
  checks.push(
    "checkout actor comes from verified identity, ignoring spoofed body identifiers",
  );
  const own = await a.http.post("/api/orders/lookup", {
    data: { code: response.order.code },
  });
  assert.equal(own.status(), 200);
  const other = await b.http.post("/api/orders/lookup", {
    data: { code: response.order.code },
  });
  assert.equal(other.status(), 404);
  const direct = await b.client
    .from("orders")
    .select("id")
    .eq("id", response.order.id);
  assert.ifError(direct.error);
  assert.equal(direct.data.length, 0);
  checks.push("HTTP and direct Data API both enforce order isolation");
  const approval = await a.client.from("reviews").insert({
    product_id: product.product_id,
    user_id: a.id,
    rating: 5,
    is_approved: true,
  });
  assert.ok(approval.error);
  checks.push("direct Data API cannot self-approve reviews");
  const cancelled = await a.http.post("/api/orders/cancel", {
    data: { code: response.order.code },
  });
  assert.equal(cancelled.status(), 200);
  checks.push("verified owner can cancel through the server endpoint");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/auth-http.json",
    JSON.stringify({ checks, passed: checks.length }, null, 2) + "\n",
  );
  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally {
  for (const id of orders) {
    const row = (
      await db.query(
        "select lookup_code,user_id,guest_session_hash,inventory_status,status from public.orders where id=$1",
        [id],
      )
    ).rows[0];
    if (
      row?.inventory_status === "deducted" &&
      ["new", "confirmed"].includes(row.status)
    )
      await db.query("select public.cancel_order($1,$2,$3,null)", [
        row.lookup_code,
        row.user_id,
        row.guest_session_hash,
      ]);
    await db.query("delete from private.checkout_requests where order_id=$1", [
      id,
    ]);
    await db.query("delete from public.orders where id=$1", [id]);
  }
  await db.query("delete from public.reviews where user_id=any($1::uuid[])", [
    users,
  ]);
  for (const id of users) {
    await admin.auth.admin.signOut(sessions.get(id), "global").catch(() => {});
    const result = await admin.auth.admin.deleteUser(id);
    if (result.error) console.error("Local test identity cleanup failed");
  }
  await Promise.all(contexts.map((c) => c.dispose()));
  await db.end();
}
