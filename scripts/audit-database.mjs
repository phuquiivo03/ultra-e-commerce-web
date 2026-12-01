import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
const url =
  process.env.MACHMO_AUDIT_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:56322/postgres";
const target = new URL(url);
if (!["127.0.0.1", "localhost"].includes(target.hostname))
  throw Error(
    "This audit defaults to local-only; remote access is not authorized",
  );
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin read only");
  const report = {};
  const queries = {
    version: "show server_version",
    migrations:
      "select version,name from supabase_migrations.schema_migrations order by version",
    policies:
      "select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies where schemaname in ('public','storage','private') order by schemaname,tablename,policyname",
    tableGrants:
      "select table_schema,table_name,grantee,privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('PUBLIC','anon','authenticated','service_role') order by table_name,grantee,privilege_type",
    columnGrants:
      "select table_name,column_name,grantee,privilege_type from information_schema.column_privileges where table_schema='public' and grantee in ('PUBLIC','anon','authenticated') order by table_name,column_name,grantee",
    functions:
      "select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) arguments,p.prosecdef security_definer,p.proconfig configuration,p.proacl::text acl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') order by 1,2,3",
    storage:
      "select id,public,file_size_limit,allowed_mime_types from storage.buckets order by id",
    duplicateDefaults:
      "select product_id,count(*) defaults from public.product_variants where is_default group by product_id having count(*)>1",
    categoryCycles:
      "with recursive walk as (select id,parent_id,array[id] path,false cycle from public.categories union all select c.id,c.parent_id,w.path||c.id,c.id=any(w.path) from public.categories c join walk w on c.id=w.parent_id where not w.cycle) select distinct id from walk where cycle",
    invalidVariantAmounts:
      "select id from public.product_variants where price<0 or stock<0 or compare_at_price<price",
    invalidLegacyOrders:
      "select id from public.orders where subtotal<0 or shipping_fee<0 or discount<0 or total<0 or total<>subtotal+shipping_fee-discount",
    invalidLegacyLines:
      "select id from public.order_items where price<0 or quantity<1",
    invalidLegacySpecs:
      "select id from public.products where jsonb_typeof(specs)<>'object'",
  };
  for (const [name, sql] of Object.entries(queries))
    report[name] = (await client.query(sql)).rows;
  const v2 = (
    await client.query(
      "select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='data_verified'",
    )
  ).rowCount;
  if (v2) {
    report.intentionallyHiddenActiveProducts = (
      await client.query(
        "select id,category_id from public.products where status='active' and not public.category_is_visible(category_id)",
      )
    ).rows;
    report.legacyInventory = (
      await client.query(
        "select id from public.orders where inventory_status='legacy'",
      )
    ).rows;
    report.incompleteHistoricalSnapshots = (
      await client.query(
        "select id from public.order_items where product_id is null or sku_snapshot is null",
      )
    ).rows;
    report.counts = (
      await client.query(
        "select 'products' entity,count(*)::int records from public.products union all select 'active_products',count(*)::int from public.products where status='active' union all select 'variants',count(*)::int from public.product_variants union all select 'reviews',count(*)::int from public.reviews",
      )
    ).rows;
  }
  await client.query("commit");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/audit.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      version: report.version,
      conflicts: Object.fromEntries(
        Object.entries(report)
          .filter(([key]) =>
            /duplicate|Cycles|invalid|incomplete|Hidden|legacyInventory/.test(
              key,
            ),
          )
          .map(([key, value]) => [key, value.length]),
      ),
    }),
  );
} finally {
  await client.end();
}
