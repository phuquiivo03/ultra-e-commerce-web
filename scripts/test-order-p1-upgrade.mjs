import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import pg from "pg";

const url = new URL(
  process.env.MACHMO_TEST_DATABASE_URL ??
    "postgresql://postgres@127.0.0.1:56332/postgres",
);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !["56322", "56332"].includes(url.port)
)
  throw Error("Upgrade checks require an isolated loopback database");
const name = `oms_upgrade_${randomUUID().replaceAll("-", "")}`;
const owner = new pg.Client({ connectionString: url.href });
await owner.connect();
let db;
try {
  await owner.query(`create database "${name}"`);
  const target = new URL(url);
  target.pathname = `/${name}`;
  db = new pg.Client({ connectionString: target.href });
  await db.connect();
  // Reuse the same minimal Supabase schemas as the P0 PostgreSQL harness.
  await db.query(`create schema auth; create schema storage; create schema extensions; create extension pgcrypto with schema extensions;
    create table auth.users(id uuid primary key,email text,aud text,role text);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public,extensions to anon,authenticated,service_role;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);
    alter table storage.objects enable row level security;`);
  const migration = "20261205110605_admin_order_operations_p1.sql";
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql") && f < migration)
    .sort())
    await db.query(await readFile(`supabase/migrations/${file}`, "utf8"));
  const category = randomUUID(),
    product = randomUUID();
  await db.query(
    "insert into public.categories(id,slug,name) values($1,$2,'Nâng cấp kiểm thử')",
    [category, `upgrade-${category}`],
  );
  await db.query(
    "insert into public.products(id,slug,sku,name,category_id,status) values($1,$2,$2,'Sản phẩm kiểm thử',$3,'draft')",
    [product, `upgrade-${product}`, category],
  );
  const ids = [];
  for (const status of ["packing", "shipping", "delivered"]) {
    const id = randomUUID();
    ids.push(id);
    await db.query(
      "insert into public.orders(id,lookup_code,customer_name,phone,email,address,payment_method,status) values($1,$2,'Khách thử nâng cấp','0901234567','fixture@example.invalid','Địa chỉ kiểm thử','cod',$3)",
      [id, `UPGRADE-${status}-${id}`, status],
    );
    await db.query(
      "insert into public.order_items(order_id,product_id,product_name,variant_name,sku_snapshot,quantity,price) values($1,$2,'Snapshot lịch sử','Biến thể cũ','OLD-SKU',100,1000)",
      [id, product],
    );
  }
  const before = (
    await db.query(
      "select id,status,total,inventory_status,created_at from public.orders order by id",
    )
  ).rows;
  await db.query(await readFile(`supabase/migrations/${migration}`, "utf8"));
  assert.deepEqual(
    (
      await db.query(
        "select id,status,total,inventory_status,created_at from public.orders order by id",
      )
    ).rows,
    before,
  );
  const checks = (
    await db.query(
      "select i.order_id,c.checked_quantity,c.version,i.sku_snapshot from public.order_item_packing_checks c join public.order_items i on i.id=c.order_item_id",
    )
  ).rows;
  assert.equal(checks.length, 1);
  assert.equal(checks[0].order_id, ids[0]);
  assert.equal(checks[0].checked_quantity, 0);
  assert.equal(checks[0].version, "0");
  assert.equal(checks[0].sku_snapshot, "OLD-SKU");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.orders where packed_at is not null",
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (await db.query("select count(*)::int n from public.order_shipments"))
      .rows[0].n,
    0,
  );
  assert.equal(
    (await db.query("select count(*)::int n from public.order_email_outbox"))
      .rows[0].n,
    0,
  );
  for (const [status, payment] of [
    ["new", "pending"],
    ["new", "paid"],
    ["confirmed", "paid"],
  ]) {
    const id = randomUUID();
    await db.query(
      "insert into public.orders(id,lookup_code,customer_name,phone,address,payment_method,payment_status,status) values($1,$2,'Khách lịch sử','0901234567','Địa chỉ kiểm thử','bank_transfer',$3,$4)",
      [id, `LEGACY-${id}`, payment, status],
    );
  }
  const historical = (
    await db.query(
      "select to_jsonb(o) snapshot from public.orders o order by id",
    )
  ).rows;
  for (const filename of [
    "20261205120427_packing_submit_on_completion.sql",
    "20261206070852_manual_vietqr_bank_transfer.sql",
  ])
    await db.query(await readFile(`supabase/migrations/${filename}`, "utf8"));
  const afterTransfer = (
    await db.query(
      "select to_jsonb(o)-'payment_reference'-'payment_bank_snapshot'-'payment_reported_at' snapshot from public.orders o order by id",
    )
  ).rows;
  assert.deepEqual(afterTransfer, historical);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.orders where payment_reference is not null or payment_bank_snapshot is not null or payment_reported_at is not null",
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (await db.query("select count(*)::int n from public.order_email_outbox"))
      .rows[0].n,
    0,
  );
  const report = {
    passed: 5,
    checks: [
      "clean P0-to-P1 upgrade preserves orders and inventory markers",
      "existing packing orders initialize incomplete historical checklists",
      "historical shipped/delivered orders retain null packing and no fabricated shipments",
      "migration schedules no historical emails",
      "VietQR upgrade preserves all historical COD/bank order values and leaves unknown payment destinations/references null",
    ],
    localOnly: true,
  };
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/order-p1-upgrade.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db?.end();
  // Delete only the temporary database created above, never the supplied target.
  await owner.query(`drop database if exists "${name}"`);
  await owner.end();
}
