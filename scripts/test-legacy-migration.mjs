import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
// Disposable database inside ONLY the isolated PostgreSQL 15 compatibility container.
const rootUrl = "postgresql://postgres@127.0.0.1:56332/postgres";
const admin = new pg.Client({ connectionString: rootUrl });
await admin.connect();
const database = `machmo_upgrade_${randomUUID().replaceAll("-", "")}`;
await admin.query(`create database "${database}"`);
const target = new URL(rootUrl);
target.pathname = `/${database}`;
const client = new pg.Client({ connectionString: target.toString() });
await client.connect();
const checks = [];
async function check(name, fn) {
  await fn();
  checks.push(name);
  console.log(`PASS ${name}`);
}
try {
  await client.query(`create schema auth;create schema storage;create schema extensions;create extension pgcrypto with schema extensions;
 create table auth.users(id uuid primary key,email text,aud text,role text);
 create function auth.uid() returns uuid language sql stable set search_path='' as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public,extensions to anon,authenticated,service_role;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id));
 alter table storage.objects enable row level security;
 create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text);`);
  const migrations = (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const baseline = await readFile(
    `supabase/migrations/${migrations[0]}`,
    "utf8",
  );
  await check("baseline refuses any pre-existing public table", async () => {
    await client.query("create table public.test_existing(id int)");
    await assert.rejects(
      () => client.query(baseline),
      /BASELINE_REPLAY_REFUSED/,
    );
    assert.equal(
      (await client.query("select to_regclass('public.products') existing"))
        .rows[0].existing,
      null,
    );
    await client.query("drop table public.test_existing");
  });
  await client.query(baseline);
  await client.query(
    "insert into supabase_migrations.schema_migrations(version,name) values($1,$2)",
    [migrations[0].split("_")[0], migrations[0]],
  );
  const product = randomUUID(),
    v1 = randomUUID(),
    v2 = randomUUID(),
    user = randomUUID(),
    order = randomUUID(),
    code = "MM-" + randomUUID().replaceAll("-", "").toUpperCase();
  await client.query(
    "insert into auth.users(id,email) values($1,'legacy-test@example.invalid')",
    [user],
  );
  await client.query(
    "insert into public.products(id,slug,sku,name,specs) values($1,'legacy-upgrade-test','LEGACY-TEST','Legacy fixture','{\"legacy_voltage\":\"5V\"}')",
    [product],
  );
  await client.query(
    "insert into public.product_variants(id,product_id,name,sku,price,stock,is_default) values($1,$3,'A','LEGACY-A',1000,7,true),($2,$3,'B','LEGACY-B',2000,3,true)",
    [v1, v2, product],
  );
  await client.query(
    "insert into public.orders(id,lookup_code,user_id,customer_name,phone,address,payment_method,subtotal,total) values($1,$2,$3,'Legacy fixture','0900000000','Local test only','cod',2000,2000)",
    [order, code, user],
  );
  await client.query(
    "insert into public.order_items(order_id,variant_id,product_name,price,quantity) values($1,$2,'Original historical name',1000,2)",
    [order, v1],
  );
  const v2sql = await readFile(`supabase/migrations/${migrations[1]}`, "utf8");
  await check(
    "duplicate-default preflight aborts without deleting records or applying DDL",
    async () => {
      await assert.rejects(
        () => client.query(v2sql),
        /RECONCILE_DUPLICATE_DEFAULT_VARIANTS/,
      );
      await client.query("rollback");
      assert.equal(
        (
          await client.query(
            "select count(*)::int n from public.product_variants where product_id=$1",
            [product],
          )
        ).rows[0].n,
        2,
      );
      assert.equal(
        (
          await client.query(
            "select count(*)::int n from information_schema.columns where table_schema='public' and table_name='products' and column_name='mpn'",
          )
        ).rows[0].n,
        0,
      );
    },
  );
  // Explicitly choose a default for THIS synthetic fixture; production conflicts require operator-provided truth.
  await client.query(
    "update public.product_variants set is_default=false where id=$1",
    [v2],
  );
  for (const file of migrations.slice(1)) {
    await client.query(await readFile(`supabase/migrations/${file}`, "utf8"));
    await client.query(
      "insert into supabase_migrations.schema_migrations(version,name) values($1,$2)",
      [file.split("_")[0], file],
    );
  }
  await check(
    "orphaned active legacy product stays intact and invisible",
    async () => {
      const row = (
        await client.query(
          "select name,status,is_genuine,specs from public.products where id=$1",
          [product],
        )
      ).rows[0];
      assert.equal(row.status, "active");
      assert.equal(row.is_genuine, true);
      assert.deepEqual(row.specs, { legacy_voltage: "5V" });
      await client.query("set role anon");
      try {
        assert.equal(
          (
            await client.query("select id from public.products where id=$1", [
              product,
            ])
          ).rowCount,
          0,
        );
      } finally {
        await client.query("reset role");
      }
    },
  );
  const category = randomUUID();
  await check(
    "unrelated hierarchy edits do not force hidden legacy data changes",
    async () => {
      await client.query(
        "insert into public.categories(id,slug,name) values($1,'upgrade-test-category','Upgrade fixture')",
        [category],
      );
    },
  );
  await check(
    "making invalid legacy data visible fails without rewriting it",
    async () => {
      await client.query("begin");
      await client.query(
        "update public.products set category_id=$1,is_genuine=null where id=$2",
        [category, product],
      );
      await assert.rejects(() => client.query("commit"), /UNKNOWN_SPEC_KEY/);
      await client.query("rollback");
      assert.equal(
        (
          await client.query(
            "select category_id from public.products where id=$1",
            [product],
          )
        ).rows[0].category_id,
        null,
      );
    },
  );
  await check(
    "legacy order amounts/names and inventory survive migration; cancellation requires reconciliation",
    async () => {
      assert.equal(
        (
          await client.query(
            "select stock from public.product_variants where id=$1",
            [v1],
          )
        ).rows[0].stock,
        7,
      );
      const historical = (
        await client.query(
          "select product_name,price,quantity,product_id,sku_snapshot from public.order_items where order_id=$1",
          [order],
        )
      ).rows[0];
      assert.equal(historical.product_name, "Original historical name");
      assert.equal(Number(historical.price), 1000);
      assert.equal(historical.quantity, 2);
      assert.equal(historical.product_id, product);
      assert.equal(historical.sku_snapshot, "LEGACY-A");
      assert.equal(
        (
          await client.query(
            "select inventory_status from public.orders where id=$1",
            [order],
          )
        ).rows[0].inventory_status,
        "legacy",
      );
      await assert.rejects(
        () =>
          client.query("select public.cancel_order($1,$2,null,null)", [
            code,
            user,
          ]),
        /LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION/,
      );
      assert.equal(
        (
          await client.query(
            "select stock from public.product_variants where id=$1",
            [v1],
          )
        ).rows[0].stock,
        7,
      );
    },
  );
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/legacy-upgrade.json",
    JSON.stringify({ checks, passed: checks.length }, null, 2) + "\n",
  );
} finally {
  await client.end();
  await admin.query(`drop database "${database}"`);
  await admin.end();
}
