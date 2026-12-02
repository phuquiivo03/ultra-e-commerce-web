import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import pg from "pg";

export async function cloudEnvironment() {
  const base = parseEnv(await readFile(".env", "utf8"));
  const app = parseEnv(await readFile(".env.local", "utf8"));
  const env = { ...base, ...app, ...process.env };
  const ref = env.SUPABASE_EXPECTED_PROJECT_REF;
  if (env.MACHMO_ENV !== "staging" || !ref ||
      env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co`)
    throw Error("Cloud RBAC tools require an explicitly configured staging project");
  const database = new URL(env.SUPABASE_DATABASE_URL);
  if (database.hostname !== `db.${ref}.supabase.co` &&
      !(database.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(database.username) === `postgres.${ref}`))
    throw Error("Database URL does not match the staging project");
  return env;
}

export async function connectCloud(env) {
  env ??= await cloudEnvironment();
  const db = new pg.Client({
    connectionString: env.SUPABASE_DATABASE_URL,
    ssl: { ca: await readFile("supabase/certs/prod-ca-2021.crt", "utf8"), rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
    application_name: "machmo-rbac-operator",
  });
  await db.connect();
  return db;
}

export function transactionBody(sql) {
  const match = /^begin;\s*([\s\S]*)\s*commit;\s*$/i.exec(sql.trim());
  if (!match) throw Error("Expected a single, explicit migration transaction");
  return match[1];
}
