import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { cloudEnvironment } from "./database/cloud.mjs";

const action = process.argv[2] ?? "plan";
if (!["plan", "apply", "status"].includes(action))
  throw Error("Usage: node scripts/migrate-database.mjs plan|apply|status");
const env = await cloudEnvironment();
const connection = new URL(env.SUPABASE_DATABASE_URL);
connection.searchParams.set("sslmode", "verify-full");
connection.searchParams.set("sslrootcert", resolve("supabase/certs/prod-ca-2021.crt"));
console.log(`${action}: ${env.MACHMO_ENV} / ${env.SUPABASE_EXPECTED_PROJECT_REF}`);
const args = action === "status"
  ? ["migration", "list"]
  : ["db", "push", "--skip-vault", ...(action === "plan" ? ["--dry-run"] : ["--yes"])];
// Explicit URL avoids accidentally using a stale CLI-linked staging project.
const result = spawnSync("supabase", [...args, "--db-url", connection.href], {
  encoding: "utf8",
  maxBuffer: 8 * 1024 * 1024,
});
// Some CLI errors include the connection string. Keep credentials out of logs.
for (const output of [result.stdout, result.stderr]) {
  if (output) console.log(output
    .split(connection.href).join("[REDACTED_DATABASE_URL]")
    .split(env.SUPABASE_DATABASE_URL).join("[REDACTED_DATABASE_URL]")
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED_DATABASE_URL]")
    .split(connection.password).join("[REDACTED]")
    .split(decodeURIComponent(connection.password)).join("[REDACTED]")
    .trimEnd());
}
if (result.error) throw Error("Could not run Supabase CLI; install the pinned version documented in docs/database-environments.md");
process.exitCode = result.status ?? 1;
