// Rehearses by default against the explicitly configured staging project.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import {
  cloudEnvironment,
  connectCloud,
  transactionBody,
} from "./database/cloud.mjs";
const filename = "20261206140726_product_sourcing_p0.sql";
const reviewed = [filename, "20261206154821_sourcing_actor_hardening.sql"];
const env = await cloudEnvironment(),
  db = await connectCloud(env);
const changes = [];
try {
  await db.query("begin");
  await db.query(
    "set local lock_timeout='10s';set local statement_timeout='60s'",
  );
  await db.query(
    "select pg_advisory_xact_lock(hashtext('machmo-sourcing-migration'))",
  );
  const history = (
    await db.query(
      "select version from supabase_migrations.schema_migrations order by version",
    )
  ).rows.map((r) => r.version);
  const files = (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const known = files.map((f) => f.split("_")[0]);
  assert.ok(
    history.every((v) => known.includes(v)),
    "Unknown remote migration; review before proceeding",
  );
  assert.deepEqual(
    files.filter(
      (f) => !reviewed.includes(f) && !history.includes(f.split("_")[0]),
    ),
    [],
    "Apply missing prerequisites separately",
  );
  for (const file of reviewed) {
    const v = file.split("_")[0],
      sql = await readFile(`supabase/migrations/${file}`, "utf8"),
      alreadyApplied = history.includes(v);
    if (!alreadyApplied) {
      await db.query(transactionBody(sql));
      await db.query(
        "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
        [v, file.slice(v.length + 1, -4), [sql]],
      );
    }
    changes.push({
      migration: file,
      sha256: createHash("sha256").update(sql).digest("hex"),
      alreadyApplied,
    });
  }
  const alreadyApplied = changes.every((c) => c.alreadyApplied);
  const tables = (
    await db.query(
      "select relname,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'sourcing_%' order by relname",
    )
  ).rows;
  assert.equal(tables.length, 6);
  assert.ok(tables.every((t) => t.relrowsecurity));
  assert.equal(
    (
      await db.query(
        "select public from storage.buckets where id='sourcing-request-images'",
      )
    ).rows[0].public,
    false,
  );
  assert.equal(
    (
      await db.query(
        "select has_function_privilege('anon','public.finalize_sourcing_submission(uuid,text,uuid,text,uuid[])','EXECUTE') allowed",
      )
    ).rows[0].allowed,
    false,
  );
  assert.equal(
    (
      await db.query(
        "select has_table_privilege('authenticated','public.sourcing_request_notes','SELECT') allowed",
      )
    ).rows[0].allowed,
    false,
  );
  const adminPermissions = Number(
    (
      await db.query(
        "select count(*) n from public.role_permissions rp join public.roles r on r.id=rp.role_id join public.permissions p on p.id=rp.permission_id where r.name='admin' and p.name like 'sourcing.%'",
      )
    ).rows[0].n,
  );
  assert.equal(adminPermissions, 7);
  const apply = process.argv.includes("--apply");
  await db.query(apply && !alreadyApplied ? "commit" : "rollback");
  const report = {
    migrations: changes,
    environment: env.MACHMO_ENV,
    alreadyApplied,
    applied: apply && !alreadyApplied,
    rehearsedAndRolledBack: !apply && !alreadyApplied,
    tables: tables.map((t) => t.relname),
    privateBucket: true,
    adminPermissions,
  };
  await mkdir("artifacts/sourcing", { recursive: true });
  await writeFile(
    `artifacts/sourcing/migration-${apply ? "apply" : "plan"}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  await db.query("rollback");
  throw e;
} finally {
  await db.end();
}
