// Plain PostgreSQL harness for OMS transactions. No hosted data or Docker needed.
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import pg from "pg";
const bin = process.env.MACHMO_PG_BIN ?? "/opt/homebrew/opt/postgresql@17/bin";
const directory = await mkdtemp(join(tmpdir(), "machmo-oms-pg-"));
const run = (cmd, args) => {
  const r = spawnSync(join(bin, cmd), args, { encoding: "utf8" });
  if (r.status !== 0) throw Error(`${cmd} failed: ${r.stderr || r.stdout}`);
};
run("initdb", [
  "-D",
  directory,
  "-U",
  "postgres",
  "-A",
  "trust",
  "--no-locale",
  "-E",
  "UTF8",
]);
run("pg_ctl", [
  "-D",
  directory,
  "-l",
  join(directory, "server.log"),
  "-o",
  `-h 127.0.0.1 -p 56332 -k ${directory}`,
  "-w",
  "start",
]);
const db = new pg.Client({
  connectionString: "postgresql://postgres@127.0.0.1:56332/postgres",
});
try {
  await db.connect();
  await db.query(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create schema storage; create schema extensions; create extension pgcrypto with schema extensions;
 create table auth.users(id uuid primary key,email text,aud text,role text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public,extensions to anon,authenticated,service_role;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);
 alter table storage.objects enable row level security;
 create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text);`);
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.query(await readFile(`supabase/migrations/${file}`, "utf8"));
    await db.query(
      "insert into supabase_migrations.schema_migrations values($1,$2)",
      [file.split("_")[0], file],
    );
    console.log(`Applied locally: ${file}`);
  }
  await writeFile("/tmp/machmo-oms-test-cluster", directory + "\n");
  console.log(
    "Isolated PostgreSQL 17 ready at port 56332. Cluster path recorded in /tmp/machmo-oms-test-cluster.",
  );
} catch (e) {
  run("pg_ctl", ["-D", directory, "-m", "fast", "-w", "stop"]);
  throw e;
} finally {
  await db.end();
}
