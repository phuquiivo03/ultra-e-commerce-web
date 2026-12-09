// Scheduled operator worker. Default is read-only; --apply uses Storage APIs,
// never deletes storage.objects rows directly, and never removes an attachment.
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { connectCloud } from "./database/cloud.mjs";
const env = {};
for (const path of [".env", ".env.local"]) {
  try {
    Object.assign(env, parseEnv(await readFile(path, "utf8")));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
Object.assign(env, process.env);
if (
  !["staging", "production"].includes(env.MACHMO_ENV) ||
  !env.SUPABASE_EXPECTED_PROJECT_REF ||
  env.NEXT_PUBLIC_SUPABASE_URL !==
    `https://${env.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co`
)
  throw Error("Explicit hosted environment and matching project are required");
const url = new URL(env.SUPABASE_DATABASE_URL);
const ref = env.SUPABASE_EXPECTED_PROJECT_REF;
if (
  url.hostname !== `db.${ref}.supabase.co` &&
  !(
    url.hostname.endsWith(".pooler.supabase.com") &&
    decodeURIComponent(url.username) === `postgres.${ref}`
  )
)
  throw Error("Database project mismatch");
const apply = process.argv.includes("--apply"),
  client = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ),
  db = await connectCloud(env),
  bucket = client.storage.from("sourcing-request-images");
try {
  const stale = (
    await db.query(`select o.name from storage.objects o where o.bucket_id='sourcing-request-images' and o.created_at<now()-interval '24 hours'
 and o.name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\\.webp$'
 and not exists(select 1 from public.sourcing_request_images i where i.storage_path=o.name and i.request_id is not null)
 and not exists(select 1 from public.sourcing_upload_intents i where i.id::text=split_part(o.name,'/',1) and i.request_id is null and i.expires_at>=now() and i.cleanup_started_at is null)
 order by o.created_at limit 500`)
  ).rows.map((r) => r.name);
  let claimed = [];
  if (apply) {
    const result = await client.rpc("claim_sourcing_cleanup");
    if (result.error) throw Error("Cannot claim expired upload intents");
    claimed = result.data;
  }
  let removed = 0;
  for (let offset = 0; offset < stale.length; offset += 100) {
    const paths = stale.slice(offset, offset + 100);
    if (apply) {
      const result = await bucket.remove(paths);
      if (result.error)
        throw Error(
          "Storage cleanup failed; the next scheduled run will retry",
        );
      removed += paths.length;
    }
  }
  if (apply) {
    for (const id of claimed) {
      // Only delete the intent after its entire prefix is empty. An upload that
      // crashed between Storage and SQL is included even without image metadata.
      for (let batch = 0; batch < 20; batch++) {
        const objects = await bucket.list(id, { limit: 100 });
        if (objects.error) throw Error("Cannot inspect expired upload prefix");
        if (!objects.data.length) break;
        const paths = objects.data.map((o) => `${id}/${o.name}`);
        const deleted = await bucket.remove(paths);
        if (deleted.error) throw Error("Cannot remove expired upload prefix");
        removed += paths.length;
      }
      const remaining = await bucket.list(id, { limit: 1 });
      if (!remaining.error && !remaining.data.length)
        await db.query(
          "delete from public.sourcing_upload_intents where id=$1 and request_id is null and expires_at<now() and cleanup_started_at is not null",
          [id],
        );
    }
  }
  console.log(
    JSON.stringify({
      applied: apply,
      candidateObjects: stale.length,
      claimedIntents: claimed.length,
      removedObjects: removed,
    }),
  );
} finally {
  await db.end();
}
