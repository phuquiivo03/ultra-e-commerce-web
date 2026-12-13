import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";

const env = await cloudEnvironment();
const local = env;
if (local.NEXT_PUBLIC_SUPABASE_URL !== `https://${env.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co`)
  throw Error("HTTP tests require the configured Cloud staging project");
const base = "http://127.0.0.1:3118";
const admin = createClient(local.NEXT_PUBLIC_SUPABASE_URL, local.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const db = await connectCloud(env);
const processEnv = {
  ...local,
  PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
  NODE_ENV: "development", MACHMO_ENV: env.MACHMO_ENV, MACHMO_LOCAL_DEVELOPMENT: "true",
  MACHMO_DIST_DIR: ".next-machmo-v2-rbac-http",
  MACHMO_SITE_ORIGIN: base, MACHMO_TRUSTED_IP_HEADER: "", PORT: "3118",
  NEXT_TELEMETRY_DISABLED: "1",
};
const server = spawn("node", ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3118"], { env: processEnv, stdio: "ignore" });
const users = [];
const checks = [];
let productId;
let report;
const check = async (name, fn) => { await fn(); checks.push(name); console.log(`PASS ${name}`); };

async function ready() {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw Error(`Next.js test server exited (${server.exitCode})`);
    try { if ((await fetch(`${base}/login`)).status < 500) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error("Next.js Cloud-staging test server did not become ready");
}

async function actor(name, applicationRole = "") {
  const id = randomUUID();
  const email = `machmo-rbac-${name}-${id}@example.invalid`;
  const password = randomUUID() + randomUUID();
  const created = await admin.auth.admin.createUser({
    email, email_confirm: true, password,
    user_metadata: { role: "admin" },
    app_metadata: { ...(applicationRole ? { role: applicationRole } : {}) },
  });
  if (created.error) throw Error(`Test identity creation failed (${created.error.status ?? "Auth API"}, ${created.error.code ?? "no code"})`);
  const userId = created.data.user.id;
  users.push(userId);
  if (applicationRole) await db.query("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name=$2", [userId, applicationRole]);
  const cookies = [];
  const client = createServerClient(local.NEXT_PUBLIC_SUPABASE_URL, local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll: () => cookies, setAll: values => cookies.push(...values) } });
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error || !session.data.session) throw Error(`Test identity sign-in failed (${session.error?.status ?? "Auth API"}, ${session.error?.code ?? "no code"})`);
  return { id: userId, email, accessToken: session.data.session.access_token, cookie: cookies.map(({name,value}) => `${name}=${value}`).join("; ") };
}

async function route(path, { cookie, method = "GET", body } = {}) {
  return fetch(new URL(path, base), {
    method,
    headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "manual",
  });
}

async function rest(path, { user, method = "GET", body } = {}) {
  return fetch(new URL(`/rest/v1/${path}`, local.NEXT_PUBLIC_SUPABASE_URL), {
    method,
    headers: {
      apikey: local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      ...(user ? { Authorization: `Bearer ${user.accessToken}` } : {}),
      ...(body ? { "Content-Type": "application/json", Prefer: "return=representation" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

try {
  await ready();
  const customer = await actor("customer");
  const adminUser = await actor("admin", "admin");
  const productManager = await actor("product", "product_manager");
  const inventoryManager = await actor("inventory", "inventory_manager");
  const category = (await db.query("select id from public.categories where is_active order by sort_order,id limit 1")).rows[0]?.id;
  assert.ok(category, "Staging needs an existing active category");
  productId = randomUUID();
  await db.query("begin");
  try {
    await db.query("insert into public.products(id,slug,sku,name,category_id,status,is_genuine,data_verified) values($1,$2,$3,'Temporary RBAC HTTP product',$4,'draft',null,true)", [productId, `rbac-http-${productId}`, `RBAC-${productId}`, category]);
    await db.query("insert into public.product_variants(product_id,name,sku,price,stock,is_default) values($1,'RBAC HTTP variant',$2,1000,7,true)", [productId, `RBAC-V-${productId}`]);
    await db.query("commit");
  } catch (error) { await db.query("rollback"); throw error; }

  await check("anonymous page visitors are redirected to the existing Google login", async () => {
    const response = await route("/admin");
    assert.equal(response.status, 307);
    assert.match(response.headers.get("location") ?? "", /\/login\?next=%2Fadmin/);
  });
  await check("anonymous route handlers return 401", async () => {
    assert.equal((await route("/api/admin/products/publish", { method: "POST", body: { productId } })).status, 401);
  });
  await check("customer metadata cannot grant admin page or publishing access", async () => {
    assert.equal((await route("/admin", { cookie: customer.cookie })).status, 403);
    assert.equal((await route("/api/admin/products/publish", { cookie: customer.cookie, method: "POST", body: { productId } })).status, 403);
  });
  await check("RBAC REST reads stay scoped and clients cannot assign roles or change permissions", async () => {
    assert.ok((await rest("roles?select=name", { user: customer })).status < 300);
    const ownAssignments = await rest("user_roles?select=user_id", { user: customer });
    assert.deepEqual(await ownAssignments.json(), []);
    assert.ok((await rest("roles?select=name")).status >= 400, "Anonymous users must not read RBAC tables");
    const adminRoleId = (await db.query("select id from public.roles where name='admin'")).rows[0].id;
    const permissionId = (await db.query("select id from public.permissions where name='products.update'")).rows[0].id;
    for (const user of [customer, adminUser]) {
      const assignment = await rest("user_roles", { user, method: "POST", body: { user_id: user.id, role_id: adminRoleId } });
      assert.ok(assignment.status >= 400, `Role assignment unexpectedly allowed (${assignment.status})`);
      const permission = await rest(`permissions?id=eq.${permissionId}`, { user, method: "PATCH", body: { description: "unauthorized" } });
      assert.ok(permission.status >= 400, `Permission modification unexpectedly allowed (${permission.status})`);
    }
  });
  await check("admin and customers cannot bypass media permissions through the Storage HTTP API", async () => {
    for (const user of [customer, adminUser]) {
      const path = `rbac-http/${user.id}.png`;
      const response = await fetch(`${local.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/product-images/${path}`, {
        method: "POST",
        headers: { apikey: local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${user.accessToken}`, "Content-Type": "image/png" },
        body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      });
      if (response.ok) await admin.storage.from("product-images").remove([path]);
      assert.ok(!response.ok, `Browser media upload unexpectedly succeeded (${response.status})`);
    }
  });
  await check("role-based users enter admin and product managers publish through the permission-checked route", async () => {
    for (const user of [adminUser, productManager]) {
      const response = await route("/admin", { cookie: user.cookie });
      assert.equal(response.status, 307);
      assert.equal(new URL(response.headers.get("location"), base).pathname, "/admin/products");
      assert.equal((await route("/admin/products", { cookie: user.cookie })).status, 200);
    }
    const response = await route("/api/admin/products/publish", { cookie: productManager.cookie, method: "POST", body: { productId } });
    assert.equal(response.status, 200, await response.text());
  });
  await check("inventory managers enter admin but cannot publish products", async () => {
    const response = await route("/admin", { cookie: inventoryManager.cookie });
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), base).pathname, "/admin/products");
    assert.equal((await route("/api/admin/products/publish", { cookie: inventoryManager.cookie, method: "POST", body: { productId } })).status, 403);
  });
  await check("a revoked admin loses access immediately using the same session", async () => {
    await db.query("delete from public.user_roles where user_id=$1 and role_id=(select id from public.roles where name='admin')", [adminUser.id]);
    assert.equal((await route("/admin", { cookie: adminUser.cookie })).status, 403);
    assert.equal((await route("/api/admin/products/publish", { cookie: adminUser.cookie, method: "POST", body: { productId } })).status, 403);
  });
  report = { project: env.SUPABASE_EXPECTED_PROJECT_REF, passed: checks.length, checks, temporaryAccountsDeleted: true, temporaryProductDeleted: true };
} finally {
  let cleanupError;
  if (productId) await db.query("delete from public.products where id=$1", [productId]).catch(error => { cleanupError ??= error; });
  // Publication writes an audit row whose actor FK deliberately restricts Auth
  // deletion. Delete only audit entries belonging to these temporary identities.
  if (users.length) await db.query("delete from public.admin_audit_logs where actor_id=any($1::uuid[])", [users]).catch(error => { cleanupError ??= error; });
  for (const userId of users) {
    await db.query("delete from public.user_roles where user_id=$1", [userId]).catch(error => { cleanupError ??= error; });
    const deleted = await admin.auth.admin.deleteUser(userId);
    if (deleted.error) cleanupError ??= new Error(`Temporary Auth account cleanup failed (${deleted.error.status ?? "Auth API"}, ${deleted.error.code ?? "no code"})`);
  }
  if (productId && (await db.query("select 1 from public.products where id=$1", [productId])).rowCount)
    cleanupError ??= new Error("Temporary product cleanup failed");
  if (users.length && (await db.query("select 1 from auth.users where id=any($1::uuid[])", [users])).rowCount)
    cleanupError ??= new Error("Temporary Auth user cleanup failed");
  await db.end();
  if (server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise(resolve => {
      const timeout = setTimeout(() => { server.kill("SIGKILL"); resolve(); }, 5000);
      server.once("exit", () => { clearTimeout(timeout); resolve(); });
    });
  }
  if (cleanupError) throw cleanupError;
}
await mkdir("artifacts/database", { recursive: true });
await writeFile("artifacts/database/rbac-http.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ passed: checks.length, cleaned: true }));
