// Staging-only rehearsal by default, using the existing pinned-TLS operator helper.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import {
  cloudEnvironment,
  connectCloud,
  transactionBody,
} from "./database/cloud.mjs";
const version = "20261205064231",
  filename = `${version}_admin_order_management.sql`;
const sql = await readFile(`supabase/migrations/${filename}`, "utf8");
const environment = await cloudEnvironment();
const db = await connectCloud(environment);
try {
  await db.query("begin");
  await db.query(
    "set local lock_timeout='10s';set local statement_timeout='60s'",
  );
  await db.query(
    "select pg_advisory_xact_lock(hashtext('machmo-order-migration'))",
  );
  const history = (
    await db.query(
      "select version from supabase_migrations.schema_migrations order by version",
    )
  ).rows.map((r) => r.version);
  const local = (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .map((f) => f.split("_")[0])
    .sort();
  assert.deepEqual(
    history.filter((v) => v !== version),
    local.filter((v) => v !== version),
    "Migration dependencies differ; inspect before applying",
  );
  const report = {
    migration: filename,
    sha256: createHash("sha256").update(sql).digest("hex"),
    alreadyApplied: history.includes(version),
    applied: false,
    rehearsedAndRolledBack: false,
  };
  if (!report.alreadyApplied) {
    await db.query(transactionBody(sql));
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.permissions where name like 'orders.%'",
        )
      ).rows[0].n,
      10,
    );
    assert.equal(
      (
        await db.query(
          "select has_table_privilege('authenticated','public.order_notes','SELECT') allowed",
        )
      ).rows[0].allowed,
      false,
    );
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('anon','public.admin_mutate_order(uuid,bigint,text,jsonb)','EXECUTE') allowed",
        )
      ).rows[0].allowed,
      false,
    );
    if (process.argv.includes("--apply")) {
      await db.query(
        "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
        [version, "admin_order_management", [sql]],
      );
      await db.query("commit");
      report.applied = true;
    } else {
      await db.query("rollback");
      report.rehearsedAndRolledBack = true;
    }
  } else await db.query("rollback");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    `artifacts/database/order-migration-${process.argv.includes("--apply") ? "apply" : "plan"}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  await db.query("rollback");
  throw e;
} finally {
  await db.end();
}
