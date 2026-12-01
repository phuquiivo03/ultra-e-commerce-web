import { spawnSync } from "node:child_process";
import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const config = await readFile("supabase/config.toml", "utf8");
if (!config.includes('project_id = "machmo-v2-local"'))
  throw Error("Expected the isolated local project");
const result = spawnSync(
  "supabase",
  ["gen", "types", "--local", "--lang", "typescript", "--schema", "public"],
  { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
);
if (
  result.status !== 0 ||
  !result.stdout.includes("export type Database") ||
  !result.stdout.includes("catalog_search")
)
  throw Error(
    "Local type generation failed; the previous types were preserved",
  );
const target = "src/lib/supabase/database.types.ts";
const temporary = `${target}.${randomUUID()}.tmp`;
try {
  await writeFile(temporary, result.stdout, { flag: "wx" });
  await rename(temporary, target);
} finally {
  await rm(temporary, { force: true });
}
console.log(
  "Generated public database types from the isolated local database.",
);
