import { writeFile, mkdir, access } from "node:fs/promises";
import { resolve } from "node:path";
import { fixtureManifest, fingerprint, canonical } from "./database/fixtures";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";
async function main() {
  const apply = process.argv.includes("--apply");
  const env = await cloudEnvironment();
  const environment = env.MACHMO_ENV;
  if (
    environment === "staging" &&
    !process.argv.includes("--staging-authorized")
  )
    throw new Error(
      "Staging seed requires --staging-authorized and an explicitly selected profile",
    );
  const manifest = fixtureManifest();
  const missingAssets = [];
  for (const asset of manifest.assets) {
    if (!asset.startsWith("/") || asset.includes("..")) {
      missingAssets.push({ asset, reason: "Non-local asset requires review" });
      continue;
    }
    try {
      await access(resolve("public", asset.slice(1)));
    } catch {
      missingAssets.push({ asset, reason: "File missing" });
    }
  }
  const counts = Object.fromEntries(
    [...new Set(manifest.records.map((r) => r.table))].map((table) => [
      table,
      manifest.records.filter((r) => r.table === table).length,
    ]),
  );
  const report = {
    mode: apply ? "apply" : "dry-run",
    environment,
    sourceCounts: manifest.sourceCounts,
    counts,
    conflicts: manifest.conflicts,
    missingStock: manifest.missingStock,
    missingAssets,
    unverifiedDocuments: manifest.unverifiedDocuments,
    storage: {
      uploaded: 0,
      reason:
        "No authorized upload manifest provided; local fixture asset paths preserved. Public Storage URLs are public.",
    },
    inserted: 0,
    updated: 0,
    unchanged: 0,
  };
  if (apply) {
    const db = await connectCloud(env);
    try {
      await db.query("begin");
      await db.query("select private.acquire_catalog_lock()");
      for (const record of manifest.records) {
        const { table, values } = record;
        if (
          !/^[a-z_]+$/.test(table) ||
          Object.keys(values).some((k) => !/^[a-z_]+$/.test(k))
        )
          throw new Error("Invalid seed identifier");
        const hash = fingerprint(values);
        const registry = await db.query(
          "select owner,content_hash from private.seed_records where table_name=$1 and record_id=$2",
          [table, values.id],
        );
        const current = await db.query(
          `select to_jsonb(t) data from public.${table} t where id=$1`,
          [values.id],
        );
        if (registry.rowCount) {
          if (registry.rows[0].owner !== "machmo-dev-v2" || !current.rowCount)
            throw new Error(`Seed ownership conflict: ${table}/${values.id}`);
          if (registry.rows[0].content_hash === hash) {
            report.unchanged++;
            continue;
          }
          const original = Object.fromEntries(
            Object.keys(values).map((key) => [key, current.rows[0].data[key]]),
          );
          if (fingerprint(original) !== registry.rows[0].content_hash)
            throw new Error(
              `Modified seed-owned record requires manual reconciliation: ${table}/${values.id}`,
            );
        } else if (current.rowCount)
          throw new Error(
            `Refusing to adopt existing record: ${table}/${values.id}`,
          );
        const columns = Object.keys(values);
        const args = Object.values(values).map((v) =>
          v !== null && typeof v === "object" && !Array.isArray(v)
            ? JSON.stringify(v)
            : Array.isArray(v) && !["regions"].some((k) => values[k] === v)
              ? JSON.stringify(v)
              : v,
        );
        await db.query(
          `insert into public.${table}(${columns.join(",")}) values(${columns.map((_, i) => `$${i + 1}`).join(",")}) on conflict(id) do update set ${columns
            .filter((k) => k !== "id")
            .map((k) => `${k}=excluded.${k}`)
            .join(",")}`,
          args,
        );
        await db.query(
          "insert into private.seed_records(table_name,record_id,owner,content_hash) values($1,$2,'machmo-dev-v2',$3) on conflict(table_name,record_id) do update set content_hash=excluded.content_hash",
          [table, values.id, hash],
        );
        if (registry.rowCount) report.updated++;
        else report.inserted++;
      }
      await db.query("set constraints all immediate");
      await db.query("commit");
    } catch (error) {
      await db.query("rollback");
      throw error;
    } finally {
      await db.end();
    }
  }
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    `artifacts/database/seed-${apply ? "apply" : "dry-run"}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      mode: report.mode,
      sourceCounts: report.sourceCounts,
      counts,
      conflicts: report.conflicts.length,
      missingAssets: missingAssets.length,
      inserted: report.inserted,
      updated: report.updated,
      unchanged: report.unchanged,
    }),
  );
  void canonical;
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Seed failed");
  process.exitCode = 1;
});
