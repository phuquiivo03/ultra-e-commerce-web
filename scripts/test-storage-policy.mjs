import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
const db = new pg.Client({
  connectionString: "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
});
await db.connect();
const checks = [];
try {
  await db.query("begin");
  const id = randomUUID();
  await db.query(
    "insert into storage.objects(id,bucket_id,name) values($1,'product-images',$2)",
    [id, `local-policy-test-${id}.png`],
  );
  for (const cmd of ["insert", "select", "update", "delete"])
    await db.query(
      `create policy machmo_test_permissive_${cmd} on storage.objects for ${cmd} to authenticated ${cmd === "insert" ? "with check(true)" : cmd === "update" ? "using(true) with check(true)" : "using(true)"}`,
    );
  await db.query("set local role authenticated");
  assert.equal(
    (
      await db.query(
        "select has_table_privilege('authenticated','storage.objects','INSERT') allowed",
      )
    ).rows[0].allowed,
    true,
  );
  checks.push("authenticated storage INSERT grant exists; RLS is the boundary");
  await db.query("savepoint denied_insert");
  await assert.rejects(
    () =>
      db.query(
        "insert into storage.objects(bucket_id,name) values('product-images','local-policy-denied.png')",
      ),
    /row-level security/,
  );
  await db.query("rollback to savepoint denied_insert");
  checks.push("catalog object INSERT denied despite permissive policy");
  assert.equal(
    (
      await db.query(
        "update storage.objects set name='local-policy-modified.png' where id=$1",
        [id],
      )
    ).rowCount,
    0,
  );
  checks.push("catalog object UPDATE fenced");
  await db.query("savepoint denied_delete");
  await assert.rejects(
    () => db.query("delete from storage.objects where id=$1", [id]),
    /Direct deletion|Storage API|direct delet/i,
  );
  await db.query("rollback to savepoint denied_delete");
  checks.push("native Storage direct-delete guard rejects SQL deletion");
  await db.query("reset role");
  assert.equal(
    (await db.query("select id from storage.objects where id=$1", [id]))
      .rowCount,
    1,
  );
  await db.query("rollback");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/storage-policy.json",
    JSON.stringify(
      { checks, passed: checks.length, httpUploadsTested: false },
      null,
      2,
    ) + "\n",
  );
  console.log(JSON.stringify({ passed: checks.length, checks }));
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}
