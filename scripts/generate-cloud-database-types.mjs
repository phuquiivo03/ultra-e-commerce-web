import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { cloudEnvironment } from "./database/cloud.mjs";

const env = await cloudEnvironment();
const connection = new URL(env.SUPABASE_DATABASE_URL);
connection.searchParams.set("sslmode", "verify-full");
connection.searchParams.set("sslrootcert", resolve("supabase/certs/prod-ca-2021.crt"));
const result = spawnSync("supabase", ["gen", "types", "--db-url", connection.href, "--lang", "typescript", "--schema", "public"], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
if (result.status !== 0 || !result.stdout.includes("export type Database") || !result.stdout.includes('"roles"') || !result.stdout.trimEnd().endsWith("} as const"))
  throw Error("Cloud database type generation failed; existing types were preserved");
const generated = result.stdout.replace(/[ \t]+$/gm, "").trimEnd() + "\n";
const target = "src/lib/supabase/database.types.ts";
const temporary = `${target}.${randomUUID()}.tmp`;
try {
  await writeFile(temporary, generated, { flag: "wx" });
  await rename(temporary, target);
  console.log(JSON.stringify({ project: env.SUPABASE_EXPECTED_PROJECT_REF, output: target, bytes: generated.length }));
} finally {
  await rm(temporary, { force: true });
}
