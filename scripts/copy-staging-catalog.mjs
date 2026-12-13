// One-time bootstrap of an EMPTY development project. Staging is read-only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { cloudEnvironment, connectCloud, validateCloudEnvironment } from "./database/cloud.mjs";

const sourceFile = process.argv.find(arg => arg.startsWith("--source-env="))?.slice(13);
if (!sourceFile) throw Error("Provide --source-env=.env.staging; target is the configured dev profile. Default: plan only; --apply imports.");
const source = parseEnv(await readFile(sourceFile, "utf8"));
validateCloudEnvironment(source);
const target = await cloudEnvironment();
assert.equal(source.MACHMO_ENV, "staging");
assert.equal(target.MACHMO_ENV, "dev");
assert.notEqual(source.SUPABASE_EXPECTED_PROJECT_REF, target.SUPABASE_EXPECTED_PROJECT_REF);
const apply = process.argv.includes("--apply");
const tables = ["categories", "brands", "spec_definitions", "products", "product_variants", "price_tiers", "product_images", "product_documents", "product_relationships", "shipping_methods", "articles", "coupons"];
const src = await connectCloud(source);
let dst;
const uploaded = [];
let committed = false;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const sourceApi = createClient(source.NEXT_PUBLIC_SUPABASE_URL, source.SUPABASE_SERVICE_ROLE_KEY, options);
const targetApi = createClient(target.NEXT_PUBLIC_SUPABASE_URL, target.SUPABASE_SERVICE_ROLE_KEY, options);
const report = { source: source.SUPABASE_EXPECTED_PROJECT_REF, target: target.SUPABASE_EXPECTED_PROJECT_REF, mode: apply ? "apply" : "plan", tables: {}, assets: [] };
const assets = new Map();
function rewrite(value) {
  if (typeof value === "string") {
    if (value.startsWith(`${source.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`)) {
      const path = decodeURIComponent(new URL(value).pathname.split("/storage/v1/object/public/")[1]);
      const slash = path.indexOf("/");
      assert.ok(slash > 0);
      assets.set(path, { bucket: path.slice(0, slash), path: path.slice(slash + 1) });
      return target.NEXT_PUBLIC_SUPABASE_URL + value.slice(source.NEXT_PUBLIC_SUPABASE_URL.length);
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(rewrite);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v)]));
  return value;
}
const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
const hash = rows => createHash("sha256").update(canonical(rows)).digest("hex");
try {
  dst = await connectCloud(target);
  await src.query("begin isolation level repeatable read read only");
  const data = {};
  for (const table of tables) {
    assert.equal((await dst.query(`select count(*)::int n from public.${table}`)).rows[0].n, 0, `Target ${table} must be empty`);
    // Let PostgreSQL serialize dates/numerics without losing timestamp precision.
    data[table] = rewrite((await src.query(`select to_jsonb(t) record from public.${table} t order by id`)).rows.map(r => r.record));
    report.tables[table] = { count: data[table].length, sha256: hash(data[table]) };
  }
  await src.query("commit");
  report.assets = [...assets.values()];
  if (apply) {
    for (const asset of assets.values()) {
      const downloaded = await sourceApi.storage.from(asset.bucket).download(asset.path);
      if (downloaded.error) throw Error(`Source asset download failed: ${asset.bucket}/${asset.path}`);
      const bytes = Buffer.from(await downloaded.data.arrayBuffer());
      const upload = await targetApi.storage.from(asset.bucket).upload(asset.path, bytes, { contentType: downloaded.data.type, upsert: false });
      if (upload.error) throw Error(`Target asset upload failed: ${asset.bucket}/${asset.path} (${upload.error.statusCode ?? upload.error.status}: ${upload.error.message})`);
      uploaded.push(asset);
      const verification = await targetApi.storage.from(asset.bucket).download(asset.path);
      if (verification.error) throw Error("Uploaded asset could not be read back");
      assert.equal(createHash("sha256").update(Buffer.from(await verification.data.arrayBuffer())).digest("hex"), createHash("sha256").update(bytes).digest("hex"));
    }
    await dst.query("begin");
    await dst.query("set local lock_timeout='10s'; set local statement_timeout='30s'");
    await dst.query("select private.acquire_catalog_lock()");
    // Recheck after taking the write lock, before the first insert.
    for (const table of tables) assert.equal((await dst.query(`select count(*)::int n from public.${table}`)).rows[0].n, 0);
    await dst.query("alter table public.products disable trigger products_updated_at");
    for (const table of tables) {
      const rows = [...data[table]];
      if (table === "categories") {
        const ordered = [], seen = new Set();
        while (ordered.length < rows.length) {
          const next = rows.filter(r => !seen.has(r.id) && (!r.parent_id || seen.has(r.parent_id)));
          assert.ok(next.length, "Category tree has a cycle");
          for (const row of next) { ordered.push(row); seen.add(row.id); }
        }
        rows.splice(0, rows.length, ...ordered);
      }
      for (const original of rows) {
        const row = table === "products" ? { ...original, status: "draft" } : original;
        // jsonb_populate_record preserves PostgreSQL array/JSON/numeric types.
        await dst.query(`insert into public.${table} select * from jsonb_populate_record(null::public.${table},$1::jsonb)`, [JSON.stringify(row)]);
      }
    }
    for (const row of data.products) {
      const columns = Object.keys(row).filter(k => k !== "id");
      const values = Object.fromEntries(columns.map(k => [k, row[k]]));
      await dst.query(`update public.products set (${columns.join(",")})=(select ${columns.join(",")} from jsonb_populate_record(null::public.products,$1::jsonb)) where id=$2`, [JSON.stringify(values), row.id]);
    }
    await dst.query("set constraints all immediate");
    await dst.query("alter table public.products enable trigger products_updated_at");
    for (const table of tables) {
      const actual = (await dst.query(`select to_jsonb(t) record from public.${table} t order by id`)).rows.map(r => r.record);
      assert.equal(hash(actual), report.tables[table].sha256, `Imported ${table} differs from source snapshot`);
    }
    await dst.query("commit");
    committed = true;
  }
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(`artifacts/database/dev-catalog-${apply ? "apply" : "plan"}.json`, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  await src.query("rollback").catch(() => {});
  await src.end();
  if (dst) { await dst.query("rollback").catch(() => {}); await dst.end(); }
  if (!committed && uploaded.length) {
    for (const asset of uploaded) {
      const result = await targetApi.storage.from(asset.bucket).remove([asset.path]);
      if (result.error) throw Error("Imported asset cleanup failed; inspect the dev Storage bucket");
    }
  }
}
