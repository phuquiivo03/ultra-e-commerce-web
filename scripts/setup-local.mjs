import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
let existing = "";
try {
  existing = await readFile(".env.local", "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const saved = Object.fromEntries(
  existing
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
if (
  saved.NEXT_PUBLIC_SUPABASE_URL &&
  !/^http:\/\/(127\.0\.0\.1|localhost):56321\/?$/.test(
    saved.NEXT_PUBLIC_SUPABASE_URL,
  )
)
  throw Error("Refusing to replace an existing non-local environment");
const result = spawnSync("supabase", ["status", "--output", "json"], {
  encoding: "utf8",
});
let local;
try {
  local = JSON.parse(result.stdout);
} catch {
  throw Error(
    "Local Supabase is unavailable. Start only the machmo-v2-local project first.",
  );
}
if (local.API_URL !== "http://127.0.0.1:56321")
  throw Error("Unexpected local Supabase API URL");
const values = {
  ...saved,
  NEXT_PUBLIC_CATALOG_SOURCE: "database",
  MACHMO_ENV: "local",
  NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY ?? local.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: local.SECRET_KEY ?? local.SERVICE_ROLE_KEY,
  MACHMO_GUEST_SIGNING_KEY:
    saved.MACHMO_GUEST_SIGNING_KEY ?? randomBytes(48).toString("hex"),
};
if (
  !values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  !values.SUPABASE_SERVICE_ROLE_KEY
)
  throw Error("Local credentials are not available");
await writeFile(
  ".env.local",
  Object.entries(values)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n") + "\n",
  { mode: 0o600 },
);
console.log(
  "Configured ignored local environment. No credentials were printed.",
);
