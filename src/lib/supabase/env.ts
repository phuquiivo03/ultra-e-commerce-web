export type DeploymentEnvironment = "local" | "dev" | "staging" | "production";
export function publicSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Error(
      "Supabase is not configured. See .env.example and docs/supabase-v2.md.",
    );
  const parsed = new URL(url);
  if (
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  )
    throw new Error("Invalid Supabase URL");
  if (key.startsWith("sb_secret_") || key.includes("service_role"))
    throw new Error("Privileged key cannot be public");
  if (!key.startsWith("sb_publishable_")) {
    // Local Supabase CLI currently also supplies legacy anon JWTs.
    try {
      const payload = JSON.parse(atob(key.split(".")[1] ?? ""));
      if (payload.role !== "anon") throw new Error();
    } catch {
      throw new Error("Expected a publishable key or legacy anon key");
    }
  }
  return { url, key };
}
export function fixtureMode() {
  const source = process.env.NEXT_PUBLIC_CATALOG_SOURCE ?? "database";
  if (!["database", "fixtures"].includes(source))
    throw new Error("Invalid catalog source");
  if (
    source === "fixtures" &&
    process.env.MACHMO_ENV !== "local" &&
    typeof window === "undefined"
  )
    throw new Error("Fixtures require explicit MACHMO_ENV=local");
  return source === "fixtures";
}
