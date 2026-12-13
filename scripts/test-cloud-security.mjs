import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { connectCloud } from "./database/cloud.mjs";

const db = await connectCloud();
try {
  // The SQL file creates pgTAP and all fixtures inside a rolled-back transaction.
  const results = await db.query(await readFile("supabase/tests/security.test.sql", "utf8"));
  const lines = results.flatMap(result => result.rows.flatMap(row => Object.values(row))).map(String);
  for (const line of lines.filter(line => /^(?:not )?ok\b|^1\.\.|^#/.test(line))) console.log(line);
  assert.ok(lines.includes("1..40"), "Expected the pgTAP test plan");
  assert.equal(lines.filter(line => /^ok \d+/.test(line)).length, 40);
  assert.ok(!lines.some(line => /^not ok\b|^#.*(?:failed|planned)/i.test(line)), "Security assertions failed");
} finally {
  await db.query("rollback").catch(() => {});
  await db.end();
}
