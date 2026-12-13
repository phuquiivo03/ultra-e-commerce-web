import test from "node:test";
import assert from "node:assert/strict";
import { validateCloudEnvironment } from "../scripts/database/cloud.mjs";

const ref = "aaaaaaaaaaaaaaaaaaaa";
const env = {
  MACHMO_ENV: "dev",
  SUPABASE_EXPECTED_PROJECT_REF: ref,
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  SUPABASE_DATABASE_URL: `postgresql://postgres.${ref}:secret@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres`,
};

test("Cloud operator accepts dev/staging with matching direct or session connections", () => {
  for (const MACHMO_ENV of ["dev", "staging"])
    for (const SUPABASE_DATABASE_URL of [env.SUPABASE_DATABASE_URL, `postgresql://postgres:secret@db.${ref}.supabase.co:5432/postgres`])
      assert.doesNotThrow(() => validateCloudEnvironment({ ...env, MACHMO_ENV, SUPABASE_DATABASE_URL }));
});

test("Cloud operator rejects mixed projects, production, insecure TLS options and transaction pools", () => {
  for (const override of [
    { MACHMO_ENV: "production" },
    { MACHMO_ENV: "local" },
    { SUPABASE_EXPECTED_PROJECT_REF: "bbbbbbbbbbbbbbbbbbbb" },
    { NEXT_PUBLIC_SUPABASE_URL: "http://localhost:56321" },
    { SUPABASE_DATABASE_URL: env.SUPABASE_DATABASE_URL.replace(ref, "bbbbbbbbbbbbbbbbbbbb") },
    { SUPABASE_DATABASE_URL: env.SUPABASE_DATABASE_URL.replace(":5432/", ":6543/") },
    { SUPABASE_DATABASE_URL: `${env.SUPABASE_DATABASE_URL}?sslmode=disable` },
    { SUPABASE_DATABASE_URL: "invalid" },
    { SUPABASE_DATABASE_URL: undefined },
  ]) assert.throws(() => validateCloudEnvironment({ ...env, ...override }));
});
