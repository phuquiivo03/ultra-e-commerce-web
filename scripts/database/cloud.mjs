import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import pg from "pg";

export async function cloudEnvironment({ allowProduction = false } = {}) {
  // Select one complete profile. Never mix a development API with staging SQL.
  const file = process.env.MACHMO_ENV_FILE ?? ".env.local";
  let profile = {};
  try {
    profile = parseEnv(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT" || process.env.MACHMO_ENV_FILE) throw error;
  }
  const env = { ...profile, ...process.env };
  validateCloudEnvironment(env, { allowProduction });
  return env;
}

export function validateCloudEnvironment(env, { allowProduction = false } = {}) {
  const ref = env.SUPABASE_EXPECTED_PROJECT_REF;
  const allowed = allowProduction ? ["dev", "staging", "production"] : ["dev", "staging"];
  if (!allowed.includes(env.MACHMO_ENV) || !/^[a-z]{20}$/.test(ref ?? "") ||
      env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co`)
    throw Error("Cloud tools require an explicitly configured dev or staging project");
  let database;
  try {
    database = new URL(env.SUPABASE_DATABASE_URL);
  } catch {
    throw Error("SUPABASE_DATABASE_URL must be a valid PostgreSQL URL with a percent-encoded password");
  }
  if (!["postgres:", "postgresql:"].includes(database.protocol) || !database.password ||
      database.pathname !== "/postgres" || database.search || database.hash ||
      (database.port && database.port !== "5432"))
    throw Error("Use a PostgreSQL direct/session connection on port 5432 without URL options; verified TLS is configured by the tools");
  if (database.hostname !== `db.${ref}.supabase.co` &&
      !(database.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(database.username) === `postgres.${ref}`))
    throw Error("Database URL does not match the configured Supabase project");
}

export async function connectCloud(env) {
  env ??= await cloudEnvironment();
  validateCloudEnvironment(env, { allowProduction: true });
  const db = new pg.Client({
    connectionString: env.SUPABASE_DATABASE_URL,
    ssl: { ca: await readFile("supabase/certs/prod-ca-2021.crt", "utf8"), rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
    application_name: "machmo-cloud-operator",
  });
  await db.connect();
  return db;
}

export function transactionBody(sql) {
  const match = /^begin;\s*([\s\S]*)\s*commit;\s*$/i.exec(sql.trim());
  if (!match) throw Error("Expected a single, explicit migration transaction");
  return match[1];
}
