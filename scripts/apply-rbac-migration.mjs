import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { cloudEnvironment, connectCloud, transactionBody } from "./database/cloud.mjs";

const version = "20261202093616";
const filename = `${version}_rbac_foundation.sql`;
const sql = await readFile(`supabase/migrations/${filename}`, "utf8");
const env = await cloudEnvironment();
const db = await connectCloud(env);
try {
  await db.query("begin");
  await db.query("set local lock_timeout = '10s'");
  await db.query("set local statement_timeout = '60s'");
  await db.query("select pg_advisory_xact_lock(hashtext('machmo-rbac-migration'))");
  const history = (await db.query("select version from supabase_migrations.schema_migrations order by version")).rows.map(r => r.version);
  const local = (await readdir("supabase/migrations")).filter(f => f.endsWith(".sql")).map(f => f.split("_")[0]).sort();
  assert.deepEqual(history.filter(v => v !== version), local.filter(v => v !== version), "Unexpected migration history; review before applying");
  const report = {
    project: env.SUPABASE_EXPECTED_PROJECT_REF,
    migration: filename,
    sha256: createHash("sha256").update(sql).digest("hex"),
    alreadyApplied: history.includes(version),
    applied: false,
  };
  if (!report.alreadyApplied) {
    // Rehearse all DDL, seeds and grants against the actual staging schema first.
    // Rollback mode leaves no schema, assignments, history or catalog changes.
    await db.query(transactionBody(sql));
    const counts = (await db.query("select (select count(*) from public.roles)::int roles, (select count(*) from public.permissions)::int permissions, (select count(*) from public.user_roles)::int assignments")).rows[0];
    assert.deepEqual(counts, { roles: 3, permissions: 15, assignments: 0 });
    assert.equal((await db.query("select has_function_privilege('anon','public.publish_product(uuid)','EXECUTE') allowed")).rows[0].allowed, false);
    if (process.argv.includes("--apply")) {
      await db.query("insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)", [version, "rbac_foundation", [sql]]);
      await db.query("commit");
      report.applied = true;
    } else {
      await db.query("rollback");
      report.rehearsedAndRolledBack = true;
    }
  } else {
    await db.query("rollback");
  }
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(`artifacts/database/rbac-migration-${process.argv.includes("--apply") ? "apply" : "plan"}.json`, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}
