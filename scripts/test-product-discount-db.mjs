import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { connectCloud, transactionBody } from "./database/cloud.mjs";

const version = "20261213024937";
const migrationDir = new URL("../supabase/migrations/", import.meta.url);
const migration = transactionBody(await readFile(new URL(`${version}_product_percentage_discount.sql`, migrationDir), "utf8"));
const localHistory = (await readdir(migrationDir)).filter((file) => file.endsWith(".sql")).map((file) => file.split("_")[0]).sort();
const db = await connectCloud();
const actorId = randomUUID();
const roleId = randomUUID();
const categoryId = randomUUID();
const shippingId = randomUUID();
const sku = `DISCOUNT-${randomUUID()}`.toUpperCase();
const product = { name: "Product discount regression", sku, slug: sku.toLowerCase(), category_id: categoryId };
let productId;
let variants = [
  { name: "Default", sku, price: 200002, stock: 1000, is_default: true, is_active: true, tiers: [{ min_qty: 10, price: 180002 }] },
  { name: "Extra", sku: `${sku}-B`, price: 100002, stock: 1000, is_default: false, is_active: true },
];

async function asRole(role, actor, fn) {
  assert.ok(["authenticated", "anon", "service_role"].includes(role));
  await db.query("savepoint discount_call");
  try {
    await db.query(`set local role ${role}`);
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [actor ?? ""]);
    const result = await fn();
    await db.query("reset role");
    await db.query("release savepoint discount_call");
    return result;
  } catch (error) {
    await db.query("rollback to savepoint discount_call");
    await db.query("release savepoint discount_call");
    throw error;
  }
}
const save = (patch = {}, expected = null, id = productId) => asRole("authenticated", actorId, async () => {
  const result = await db.query("select public.admin_save_product($1,$2,$3::jsonb,$4::jsonb) id", [
    id ?? null, expected, JSON.stringify({ ...product, ...patch }), JSON.stringify(variants),
  ]);
  return result.rows[0].id;
});
const saved = async () => (await db.query("select discount_percent,price_from::int,price_to::int from public.products where id=$1", [productId])).rows[0];
const search = (filters, sort = "price_asc") => asRole("anon", null, async () => (await db.query(
  "select public.catalog_search($1,$2::jsonb,'',$3,1,12) result", [product.slug, JSON.stringify(filters), sort],
)).rows[0].result);
const testBank = { bankBin: "970418", bankName: "BIDV", accountNumber: "7110428482", accountName: "TEST ACCOUNT ONLY", zaloUrl: "https://zalo.me/test-fixture" };
const checkout = (quantity, expectedTotal, extra = {}) => asRole("service_role", null, async () => (await db.query(
  "select public.create_order($1::jsonb,null,$2,$2,true,$3::jsonb) result", [JSON.stringify({
    idempotencyKey: randomUUID(), items: [{ variantId: variants[0].id, quantity }],
    name: "Người kiểm thử", phone: "0901234567", address: "Địa chỉ kiểm thử", city: "test", ward: "Phường kiểm thử",
    shippingMethodId: shippingId, paymentMethod: "bank_transfer", expectedTotal, ...extra,
  }), "a".repeat(64), JSON.stringify(testBank)],
)).rows[0].result);

const migrationState = async () => (await db.query(`
  select array(select version from supabase_migrations.schema_migrations order by version) history,
    exists(select from information_schema.columns where table_schema='public' and table_name='products'
      and column_name='discount_percent') discount_column`
)).rows[0];

try {
  await db.query("begin");
  await db.query("set local statement_timeout='30s'; set local lock_timeout='5s'; set local idle_in_transaction_session_timeout='15s'");
  const initial = await migrationState();
  assert.deepEqual(initial.history.filter((item) => item !== version), localHistory.filter((item) => item !== version), "Staging migration history differs from this checkout");
  assert.equal(initial.history.includes(version), initial.discount_column, "Staging discount schema differs from its migration history");
  if (!initial.discount_column) await db.query(migration);
  await db.query("insert into auth.users(id,email) values($1,$2)", [actorId, `discount-${actorId}@example.invalid`]);
  await db.query("insert into public.roles(id,name,description) values($1,$2,'Discount test')", [roleId, `discount_${roleId.replaceAll("-", "")}`]);
  await db.query("insert into public.role_permissions(role_id,permission_id) select $1,id from public.permissions where name in ('products.create','products.update','products.pricing.manage','inventory.manage')", [roleId]);
  await db.query("insert into public.user_roles(user_id,role_id) values($1,$2)", [actorId, roleId]);
  await db.query("insert into public.categories(id,slug,name,is_active) values($1,$2,$2,true)", [categoryId, product.slug]);
  await db.query("insert into public.shipping_methods(id,code,name,fee,is_active,is_test,regions) values($1,$2,'Test shipping',25000,true,true,array['test'])", [shippingId, sku]);

  productId = await save({ discount_percent: 25 });
  assert.deepEqual(await saved(), { discount_percent: 25, price_from: 75002, price_to: 150002 });
  const rows = (await db.query("select id,sku from public.product_variants where product_id=$1", [productId])).rows;
  variants = variants.map((v) => ({ ...v, id: rows.find((row) => row.sku === v.sku).id }));
  await save();
  assert.equal((await saved()).discount_percent, 25);
  await assert.rejects(() => save({ discount_percent: 10 }, "2000-01-01T00:00:00Z"), /PRODUCT_CONFLICT/);
  for (const invalid of [null, "20", 10.5, -1, 101]) await assert.rejects(() => save({ discount_percent: invalid }), /INVALID_PRODUCT_DISCOUNT/);
  assert.equal((await saved()).discount_percent, 25);
  console.log("PASS create, reload, omitted discounts, validation and optimistic locking");

  // Remove tier rows so a content-only save exercises the discount permission alone.
  await db.query("savepoint discount_permission");
  await db.query("delete from public.price_tiers where variant_id=$1", [variants[0].id]);
  const originalVariants = variants;
  variants = variants.map((v) => ({ ...v, tiers: undefined }));
  await db.query("delete from public.role_permissions where role_id=$1 and permission_id=(select id from public.permissions where name='products.pricing.manage')", [roleId]);
  await save({ discount_percent: 25 });
  await assert.rejects(() => save({ discount_percent: 30 }), /FORBIDDEN_PRICING/);
  await assert.rejects(() => save({ ...product, sku: `${sku}-COPY`, slug: `${product.slug}-copy`, discount_percent: 30 }, null, null), /FORBIDDEN_PRICING/);
  await db.query("rollback to savepoint discount_permission");
  variants = originalVariants;
  assert.equal((await saved()).discount_percent, 25);
  console.log("PASS pricing permission enforced by database for create and update");

  await db.query("update public.products set status='active' where id=$1", [productId]);
  const result = await search({ minPrice: 75002, maxPrice: 75002 });
  assert.deepEqual(result.ids, [productId]);
  assert.equal((await search({ minPrice: 100002, maxPrice: 100002 })).total, 0);
  assert.equal(result.facets.price["under-100k"], 1);
  const otherProduct = randomUUID();
  await db.query("insert into public.products(id,name,sku,slug,category_id,status) values($1,'Other',$2,$3,$4,'draft')", [otherProduct, `${sku}-OTHER`, `${product.slug}-other`, categoryId]);
  await db.query("insert into public.product_variants(product_id,name,sku,price,stock,is_default) values($1,'Default',$2,80000,10,true)", [otherProduct, `${sku}-OTHER`]);
  await db.query("update public.products set status='active' where id=$1", [otherProduct]);
  assert.deepEqual((await search({}, "price_asc")).ids, [productId, otherProduct]);
  assert.deepEqual((await search({}, "price_desc")).ids, [otherProduct, productId]);
  console.log("PASS catalog price filters, facets and sorting use discounted variant prices");

  await assert.rejects(() => checkout(1, 225002), /PRICE_CHANGED/);
  await assert.rejects(() => checkout(1, 175002, { coupon: "MACHMO10" }), /FEATURE_NOT_ENABLED/);
  const first = await checkout(1, 175002);
  assert.equal(first.subtotal, 150002);
  assert.equal(first.discount, 0);
  assert.equal(first.items[0].unitPrice, 150002);
  const bulk = await checkout(10, 1375020);
  assert.equal(bulk.subtotal, 1350020);
  assert.equal(bulk.items[0].unitPrice, 135002);
  assert.equal(bulk.discount, 0);
  console.log("PASS authoritative checkout, unit rounding and quantity tiers; voucher discount remains separate");

  await save({ discount_percent: 0 });
  assert.deepEqual(await saved(), { discount_percent: 0, price_from: 100002, price_to: 200002 });
  assert.equal((await checkout(1, 225002)).items[0].unitPrice, 200002);
  await save({ discount_percent: 100 });
  assert.deepEqual(await saved(), { discount_percent: 100, price_from: 0, price_to: 0 });
  assert.equal((await checkout(1, 25000)).items[0].unitPrice, 0);
  assert.equal((await db.query("select price::int from public.order_items where order_id=$1", [first.id])).rows[0].price, 150002);
  const audit = (await db.query("select before_data->'discount_percent' before,after_data->'discount_percent' after from public.admin_audit_logs where entity_id=$1 and after_data->>'discount_percent'='100'", [productId])).rows[0];
  assert.deepEqual(audit, { before: 0, after: 100 });
  await db.query("update public.products set discount_percent=20 where id=$1", [productId]);
  assert.deepEqual(await saved(), { discount_percent: 20, price_from: 80002, price_to: 160002 });
  await db.query("savepoint invalid_direct_discount");
  await assert.rejects(() => db.query("update public.products set discount_percent=101 where id=$1", [productId]), /products_discount_percent_valid/);
  await db.query("rollback to savepoint invalid_direct_discount");
  console.log("PASS zero/100 percent, immutable order snapshots, audit and summary updates");

  assert.equal((await db.query("select has_function_privilege('anon','public.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE') allowed")).rows[0].allowed, false);
  assert.equal((await db.query("select has_function_privilege('authenticated','private.create_order_before_vietqr(jsonb,uuid,text,text,boolean)','EXECUTE') allowed")).rows[0].allowed, false);
  await db.query("set constraints all immediate");
  console.log("PASS deferred catalog constraints and existing RPC access restrictions");

  await db.query("rollback");
  assert.deepEqual(await migrationState(), initial);
  const remaining = (await db.query(`
    select exists(select from auth.users where id=$1) actor,
      exists(select from public.roles where id=$2) role,
      exists(select from public.categories where id=$3) category,
      exists(select from public.orders where shipping_method_id=$4) orders,
      exists(select from public.shipping_methods where id=$4) shipping,
      exists(select from public.products where sku in ($5,$5 || '-COPY',$5 || '-OTHER')) products`,
    [actorId, roleId, categoryId, shippingId, sku],
  )).rows[0];
  assert.ok(Object.values(remaining).every((exists) => !exists), "A staging fixture remained after rollback");
  console.log(initial.discount_column ? "PASS staging fixtures rolled back." : "PASS staging fixtures and rehearsed migration rolled back.");
} finally {
  await db.end();
}
