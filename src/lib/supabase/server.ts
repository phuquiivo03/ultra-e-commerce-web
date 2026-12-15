import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { publicSupabaseEnv } from "./env";
import type { DeploymentEnvironment } from "./env";
export function createPublicSupabase() {
  const { url, key } = publicSupabaseEnv();
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// Request scoped. Never memoize authenticated clients across requests.
export async function createServerSupabase() {
  const { url, key } = publicSupabaseEnv();
  const jar = await cookies();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values)
            jar.set(name, value, options);
        } catch {
          /* Server components cannot set cookies; proxy refreshes them. */
        }
      },
    },
  });
}
export function deploymentEnvironment() {
  const environment = process.env.MACHMO_ENV;
  if (!["local", "dev", "staging", "production"].includes(environment ?? ""))
    throw new Error("MACHMO_ENV is required");
  const { url } = publicSupabaseEnv();
  const host = new URL(url).hostname;
  if (environment === "local") {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(host))
      throw new Error("Local environment requires a loopback Supabase URL");
  } else if (
    new URL(url).protocol !== "https:" ||
    host !== `${process.env.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co` ||
    !process.env.SUPABASE_EXPECTED_PROJECT_REF
  ) {
    throw new Error(
      "Supabase project does not match the configured environment",
    );
  }
  return environment as DeploymentEnvironment;
}
export function createPrivilegedSupabase() {
  deploymentEnvironment();
  const { url } = publicSupabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Server Supabase credentials are missing");
  if (!key.startsWith("sb_secret_")) {
    try {
      if (
        JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"))
          .role !== "service_role"
      )
        throw new Error();
    } catch {
      throw new Error("Expected a server secret or legacy service-role key");
    }
  }
  return createClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
export async function verifiedIdentity() {
  const client = await createServerSupabase();
  const { data, error } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError")
    throw new Error("Could not verify identity");
  return data.user;
}
