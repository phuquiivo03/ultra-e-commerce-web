import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { connectCloud, transactionBody } from "./database/cloud.mjs";

// Always rolls back fixtures and any rehearsed migration on configured staging.
const migration = "20261209103812_preserve_new_product_variants.sql";
const db = await connectCloud();
const actorId = randomUUID();
const sku = `EDITOR-${randomUUID()}`.toUpperCase();
const product = { name: "Product editor regression", sku, slug: sku.toLowerCase(), status: "draft" };
const primary = { name: "Cấu hình mặc định", sku, price: 10000, stock: 7, is_default: true, is_active: true };
const extra = { ...primary, name: "Extra variant", sku: `${sku}-B`, is_default: false };
const checks = [];
let productId;

async function save(variants) {
  await db.query("savepoint editor_save");
  await db.query("set local role authenticated");
  try {
    const result = await db.query(
      "select public.admin_save_product($1::uuid,null,$2::jsonb,$3::jsonb) id",
      [productId ?? null, JSON.stringify(product), JSON.stringify(variants)],
    );
    productId = result.rows[0].id;
  } catch (error) {
    await db.query("rollback to savepoint editor_save");
    throw error;
  } finally {
    await db.query("reset role");
    await db.query("release savepoint editor_save");
  }
}

async function variants() {
  return (await db.query(
    "select id,name,sku,price::int,stock,is_active,is_default from public.product_variants where product_id=$1 order by sku",
    [productId],
  )).rows;
}

try {
  await db.query("begin");
  await db.query("set local lock_timeout='5s'; set local statement_timeout='30s'");
  if (process.argv.includes("--with-migration")) {
    await db.query(transactionBody(await readFile(`supabase/migrations/${migration}`, "utf8")));
  }
  await db.query("insert into auth.users(id,email) values($1,$2)", [actorId, `editor-${actorId}@example.invalid`]);
  await db.query("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'", [actorId]);
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)", [actorId, JSON.stringify({ sub: actorId, role: "authenticated" })]);

  await save([primary, extra]);
  const created = await variants();
  assert.equal(created.length, 2);
  assert.deepEqual(created.map(({ is_active, is_default }) => [is_active, is_default]), [[true, true], [true, false]]);
  checks.push("new primary and additional variants remain active with one default after saving and reloading");

  await db.query("insert into public.product_images(product_id,url,sort_order,alt_text,image_type) values($1,$2,0,'','photo')", [productId, "https://example.invalid/editor-regression.webp"]);
  assert.deepEqual(await variants(), created);
  checks.push("linking an uploaded image preserves persisted variant state");

  const added = { ...extra, name: "Added later", sku: `${sku}-C` };
  await save([created[0], added]);
  let current = await variants();
  assert.deepEqual(current.map(({ is_active, is_default }) => [is_active, is_default]), [[true, true], [false, false], [true, false]]);
  assert.equal(current[0].id, created[0].id);
  checks.push("adding a variant retains its new ID and only removed variants are deactivated");

  await save(current.filter(variant => variant.is_active));
  assert.deepEqual(await variants(), current);
  checks.push("repeated saves preserve existing IDs and the generated default");

  await save([]);
  current = await variants();
  assert.ok(current.every(variant => !variant.is_active && !variant.is_default));
  checks.push("an empty payload still deactivates omitted variants");

  await db.query("savepoint permission_check");
  await db.query("delete from public.user_roles where user_id=$1", [actorId]);
  await assert.rejects(() => save([primary]), /FORBIDDEN/);
  await db.query("rollback to savepoint permission_check");
  checks.push("product save still rejects callers without update permission");

  await db.query("set constraints all immediate");
  await db.query("rollback");
  assert.equal((await db.query("select count(*)::int n from public.products where id=$1", [productId])).rows[0].n, 0);
  for (const check of checks) console.log(`PASS ${check}`);
  console.log("All database fixtures and any rehearsed migration rolled back.");
} finally {
  await db.query("rollback");
  await db.end();
}
