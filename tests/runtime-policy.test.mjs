import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const { isLocalStagingDevelopment, isLoopbackOrigin, sameLoopbackOrigin } =
  loadLocalTypeScript("src/lib/server/runtime-policy.ts");

const development = {
  NODE_ENV: "development",
  MACHMO_ENV: "staging",
  MACHMO_LOCAL_DEVELOPMENT: "true",
  MACHMO_SITE_ORIGIN: "http://localhost:3000",
};

test("Cloud dev and staging can run on an explicitly enabled loopback HTTP dev runtime", () => {
  for (const MACHMO_ENV of ["dev", "staging"])
    for (const host of ["localhost", "127.0.0.1", "[::1]"])
      assert.equal(
        isLocalStagingDevelopment({
          ...development,
          MACHMO_ENV,
          MACHMO_SITE_ORIGIN: `http://${host}:3000`,
        }),
        true,
      );
});

test("local runtime opt-in never relaxes production, test or Vercel runtimes", () => {
  for (const override of [
    { NODE_ENV: "production" },
    { NODE_ENV: "test" },
    { MACHMO_ENV: "production" },
    { MACHMO_ENV: "local" },
    { MACHMO_ENV: "unknown" },
    { VERCEL: "1" },
    { MACHMO_LOCAL_DEVELOPMENT: undefined },
    { MACHMO_LOCAL_DEVELOPMENT: "false" },
    { MACHMO_LOCAL_DEVELOPMENT: "TRUE" },
  ])
    assert.equal(isLocalStagingDevelopment({ ...development, ...override }), false);
  assert.equal(isLocalStagingDevelopment({}), false);
});

test("public, LAN, malformed and decorated origins cannot enable HTTP dev cookies", () => {
  for (const origin of [
    undefined,
    "",
    "null",
    "https://ultra-e-commerce-web.vercel.app",
    "http://localhost.attacker.invalid:3000",
    "http://127.0.0.1.attacker.invalid:3000",
    "http://192.168.1.2:3000",
    "http://0.0.0.0:3000",
    "http://user:password@localhost:3000",
    "http://localhost:3000/path",
    "http://localhost:3000?query=1",
    "http://localhost:3000#fragment",
    "https://localhost:3000",
  ])
    assert.equal(
      isLocalStagingDevelopment({ ...development, MACHMO_SITE_ORIGIN: origin }),
      false,
    );
});

test("loopback aliases share an origin only on the same protocol and port", () => {
  assert.equal(sameLoopbackOrigin("http://127.0.0.1:3000", "http://localhost:3000"), true);
  assert.equal(sameLoopbackOrigin("http://[::1]:3000", "http://localhost:3000"), true);
  assert.equal(sameLoopbackOrigin("http://127.0.0.1:80", "http://localhost"), true);
  for (const origin of [
    "http://localhost:3001",
    "https://localhost:3000",
    "https://example.invalid",
    "http://localhost:3000/path",
    "null",
  ])
    assert.equal(sameLoopbackOrigin(origin, development.MACHMO_SITE_ORIGIN), false);
  assert.equal(isLoopbackOrigin("file:///localhost"), false);
});
