import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { connectCloud, transactionBody } from "./database/cloud.mjs";

const version = "20261212084712";
const name = "product_tags";
const sql = await readFile(`supabase/migrations/${version}_${name}.sql`, "utf8");
const db = await connectCloud();
try {
  await db.query("begin");
  await db.query("set local lock_timeout='5s'; set local statement_timeout='30s'");
  await db.query("select pg_advisory_xact_lock(hashtext('machmo-product-tags-migration'))");
  const history = (await db.query("select version from supabase_migrations.schema_migrations order by version")).rows.map((row) => row.version);
  const local = (await readdir("supabase/migrations")).filter((file) => file.endsWith(".sql")).map((file) => file.split("_")[0]).sort();
  assert.deepEqual(history.filter((item) => item !== version), local.filter((item) => item !== version), "Migration history differs; review before applying");
  if (history.includes(version)) {
    await db.query("rollback");
    console.log("Product tags migration already applied.");
  } else {
    await db.query(transactionBody(sql));
    assert.equal((await db.query("select count(*)::int n from public.products where tags is null or cardinality(tags)>0")).rows[0].n, 0);
    if (process.argv.includes("--apply")) {
      await db.query("insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)", [version, name, [sql]]);
      await db.query("commit");
      console.log("Product tags migration applied to configured staging database.");
    } else {
      await db.query("rollback");
      console.log("Product tags migration rehearsed and rolled back. Use --apply to persist.");
    }
  }
} finally {
  await db.query("rollback");
  await db.end();
}
