// Staging-only rehearsal by default, using the existing pinned-TLS operator helper.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import {
  cloudEnvironment,
  connectCloud,
  transactionBody,
} from "./database/cloud.mjs";
import { pendingOrderMigrations } from "./database/order-migrations.mjs";
const version = "20261206070852",
  filename = `${version}_manual_vietqr_bank_transfer.sql`;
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
  const local = (await readdir("supabase/migrations")).filter((f) =>
    f.endsWith(".sql"),
  );
  const pending = pendingOrderMigrations(history, local);
  const report = {
    migration: filename,
    sha256: createHash("sha256").update(sql).digest("hex"),
    alreadyApplied: history.includes(version),
    applied: false,
    rehearsedAndRolledBack: false,
    migrations: [],
  };
  for (const file of pending) {
    const migrationSQL = await readFile(`supabase/migrations/${file}`, "utf8");
    await db.query(transactionBody(migrationSQL));
    const migrationVersion = file.split("_")[0];
    const migrationName = file.slice(migrationVersion.length + 1, -4);
    await db.query(
      "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
      [migrationVersion, migrationName, [migrationSQL]],
    );
    report.migrations.push({
      migration: file,
      sha256: createHash("sha256").update(migrationSQL).digest("hex"),
    });
  }
  // Verify the live schema even for a repeated invocation after deployment.
  {
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.permissions where name like 'orders.%'",
        )
      ).rows[0].n,
      23,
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
    const adminPermissions = (
      await db.query(
        "select p.name from public.role_permissions rp join public.roles r on r.id=rp.role_id join public.permissions p on p.id=rp.permission_id where r.name='admin' and p.name like 'orders.%' order by p.name",
      )
    ).rows.map((row) => row.name);
    assert.deepEqual(
      adminPermissions,
      [
        "orders.bulk.confirm",
        "orders.bulk.pack",
        "orders.picking.read",
        "orders.packing.manage",
        "orders.packing.reopen",
        "orders.shipments.read",
        "orders.shipments.manage",
        "orders.print",
        "orders.export",
        "orders.export.pii",
        "orders.email.read",
        "orders.email.retry",
        "orders.email.resend",
        "orders.activity.read",
        "orders.cancel",
        "orders.complete",
        "orders.confirm",
        "orders.notes.manage",
        "orders.notes.read",
        "orders.pack",
        "orders.payment.manage",
        "orders.read",
        "orders.ship",
      ].sort(),
      "The administrator role must have all OMS permissions",
    );
    report.verifiedAdminOrderPermissions = adminPermissions.length;
    const packingSubmit = (
      await db.query(
        "select to_regprocedure('public.admin_submit_order_packing(uuid,bigint,jsonb)')::text name, has_function_privilege('authenticated','public.admin_submit_order_packing(uuid,bigint,jsonb)','EXECUTE') authenticated, has_function_privilege('anon','public.admin_submit_order_packing(uuid,bigint,jsonb)','EXECUTE') anonymous",
      )
    ).rows[0];
    assert.ok(packingSubmit.name);
    assert.equal(packingSubmit.authenticated, true);
    assert.equal(packingSubmit.anonymous, false);
    report.verifiedPackingSubmit = true;
    const transferReport = (
      await db.query(
        "select has_function_privilege('service_role','public.report_bank_transfer(text,uuid,text,text)','EXECUTE') service, has_function_privilege('anon','public.report_bank_transfer(text,uuid,text,text)','EXECUTE') anonymous, has_function_privilege('authenticated','public.report_bank_transfer(text,uuid,text,text)','EXECUTE') customer",
      )
    ).rows[0];
    assert.deepEqual(transferReport, {
      service: true,
      anonymous: false,
      customer: false,
    });
    assert.equal(
      (
        await db.query(
          "select to_regprocedure('public.create_order(jsonb,uuid,text,text,boolean)') is null retired",
        )
      ).rows[0].retired,
      true,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from information_schema.columns where table_schema='public' and table_name='orders' and column_name in ('payment_reference','payment_reported_at','payment_bank_snapshot')",
        )
      ).rows[0].n,
      3,
    );
    report.verifiedVietQrAccess = true;
  }
  if (pending.length) {
    if (process.argv.includes("--apply")) {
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
