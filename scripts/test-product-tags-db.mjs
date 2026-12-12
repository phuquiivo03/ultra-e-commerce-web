import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { connectCloud, transactionBody } from "./database/cloud.mjs";

const db = await connectCloud();
const migration = "20261212084712_product_tags.sql";
const actorId = randomUUID();
const sku = `TAGS-${randomUUID()}`.toUpperCase();
const product = { name: "Product badge regression", sku, slug: sku.toLowerCase(), status: "draft" };
let productId;

async function save(patch = {}, expected = null, id = productId, variants = []) {
  await db.query("savepoint tag_save");
  await db.query("set local role authenticated");
  try {
    const result = await db.query(
      "select public.admin_save_product($1,$2,$3::jsonb,$4::jsonb) id",
      [id ?? null, expected, JSON.stringify({ ...product, ...patch }), JSON.stringify(variants)],
    );
    return result.rows[0].id;
  } catch (error) {
    await db.query("rollback to savepoint tag_save");
    throw error;
  } finally {
    await db.query("reset role");
    await db.query("release savepoint tag_save");
  }
}

async function tags() {
  return (await db.query("select tags from public.products where id=$1", [productId])).rows[0].tags;
}

try {
  await db.query("begin");
  await db.query("set local lock_timeout='5s'; set local statement_timeout='30s'");
  if (process.argv.includes("--with-migration")) {
    await db.query(transactionBody(await readFile(`supabase/migrations/${migration}`, "utf8")));
  }
  assert.equal((await db.query("select has_function_privilege('anon','public.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE') allowed")).rows[0].allowed, false);
  await db.query("insert into auth.users(id,email) values($1,$2)", [actorId, `tags-${actorId}@example.invalid`]);
  await db.query("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'", [actorId]);
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)", [actorId, JSON.stringify({ sub: actorId, role: "authenticated" })]);

  productId = await save({ tags: [" Mới ", "Bán   chạy", "mới", "", "Ưu đãi"] });
  assert.deepEqual(await tags(), ["Mới", "Bán chạy", "Ưu đãi"]);
  console.log("PASS create saves normalized, unique Vietnamese tags in display order");

  await save({ tags: ["Đề xuất"] });
  assert.deepEqual(await tags(), ["Đề xuất"]);
  const audit = (await db.query("select before_data->'tags' before,after_data->'tags' after from public.admin_audit_logs where entity_id=$1 and action='product.updated'", [productId])).rows[0];
  assert.deepEqual(audit, { before: ["Mới", "Bán chạy", "Ưu đãi"], after: ["Đề xuất"] });
  await save();
  assert.deepEqual(await tags(), ["Đề xuất"]);
  await save({ tags: [] });
  assert.deepEqual(await tags(), []);
  console.log("PASS update, audit, omitted tags and clearing tags");

  for (const invalid of [null, "Mới", [1], [null], ["1", "2", "3", "4"], ["a".repeat(25)]]) {
    await assert.rejects(() => save({ tags: invalid }), /INVALID_PRODUCT_TAGS/);
    assert.deepEqual(await tags(), []);
  }
  await assert.rejects(() => save({ tags: ["Mới"] }, "2000-01-01T00:00:00Z"), /PRODUCT_CONFLICT/);
  console.log("PASS invalid tag payloads and stale updates are rejected atomically");

  for (const invalid of [[""], [null], ["a".repeat(25)], ["1", "2", "3", "4"]]) {
    await db.query("savepoint constraint_check");
    await assert.rejects(() => db.query("update public.products set tags=$1::text[] where id=$2", [invalid, productId]), /products_tags_valid/);
    await db.query("rollback to savepoint constraint_check");
  }
  console.log("PASS database constraint blocks invalid direct writes");

  const active = (await db.query("select p.*,p.updated_at::text updated_at from public.products p where status='active' limit 1")).rows[0];
  if (active) {
    const variants = (await db.query("select v.*, coalesce((select jsonb_agg(t) from public.price_tiers t where t.variant_id=v.id), '[]'::jsonb) tiers from public.product_variants v where product_id=$1", [active.id])).rows;
    await db.query("savepoint active_product");
    await save({ ...active, tags: ["Mới"] }, active.updated_at, active.id, variants);
    const saved = (await db.query("select status,tags from public.products where id=$1", [active.id])).rows[0];
    assert.deepEqual(saved, { status: "active", tags: ["Mới"] });
    await db.query("rollback to savepoint active_product");
    console.log("PASS published products can edit tags and retain their published status");
  }

  await db.query("delete from public.user_roles where user_id=$1", [actorId]);
  await assert.rejects(() => save({ tags: ["Mới"] }), /FORBIDDEN/);
  console.log("PASS product permission checks still reject unauthorized writes");
  await db.query("set constraints all immediate");
  await db.query("rollback");
  assert.equal((await db.query("select count(*)::int n from public.products where id=$1", [productId])).rows[0].n, 0);
  console.log("All database fixtures and any rehearsed migration rolled back.");
} finally {
  await db.query("rollback");
  await db.end();
}
