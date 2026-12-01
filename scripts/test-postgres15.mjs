import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
// Compatibility harness, NOT a replacement for the full Supabase 17 integration environment.
const url = "postgresql://postgres@127.0.0.1:56332/postgres";
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const version = (await client.query("show server_version_num")).rows[0]
    .server_version_num;
  if (!version.startsWith("15"))
    throw Error("Expected isolated PostgreSQL 15 container");
  const existing = (
    await client.query("select to_regclass('public.products') existing")
  ).rows[0].existing;
  if (existing && !process.argv.includes("--apply-pending"))
    throw Error(
      "Existing harness requires --apply-pending; baseline replay is forbidden",
    );
  if (!existing) {
    await client.query(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
 create schema auth;create schema storage;create schema extensions;create extension pgcrypto with schema extensions;
 create table auth.users(id uuid primary key,email text,aud text,role text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated,service_role;
 grant usage on schema public,extensions to anon,authenticated,service_role;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id));
 alter table storage.objects enable row level security;
 create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text);`);
  }
  const applied = new Set(
    (
      await client.query(
        "select version from supabase_migrations.schema_migrations",
      )
    ).rows.map((r) => r.version),
  );
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (applied.has(file.split("_")[0])) continue;
    await client.query(await readFile(`supabase/migrations/${file}`, "utf8"));
    await client.query(
      "insert into supabase_migrations.schema_migrations(version,name) values($1,$2)",
      [file.split("_")[0], file],
    );
  }
  console.log(
    "All pending migrations verified on the isolated PostgreSQL 15 compatibility harness.",
  );
} finally {
  await client.end();
}
const result = spawnSync(process.execPath, ["scripts/test-database.mjs"], {
  env: {
    ...process.env,
    MACHMO_TEST_DATABASE_URL: url,
    MACHMO_TEST_SKIP_PGTAP: "1",
  },
  stdio: "inherit",
});
process.exitCode = result.status ?? 1;
