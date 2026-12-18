import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import ts from "typescript";
import { loadLocalTypeScript } from "./load-typescript.mjs";

function setup() {
  const entries = new Map();
  const calls = [];
  let version = 1;
  let fail = false;
  let environment = "one";
  const products = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    slug: `product-${i}`,
    name: `Product ${i}`,
  }));
  const server = {
    createPublicSupabase() {
      return {
        from(table) {
          calls.push(table);
          const query = {
            select() {
              return query;
            },
            order() {
              return query;
            },
            range(start, end) {
              return Promise.resolve({
                data: products
                  .slice(start, end + 1)
                  .map((p) => ({ ...p, version })),
                error: fail ? { message: "offline" } : null,
              });
            },
          };
          return query;
        },
        rpc(name, args) {
          calls.push([name, args]);
          return Promise.resolve({
            data: { ids: [String(version)], total: 1, facets: {} },
            error: fail ? { message: "offline" } : null,
          });
        },
      };
    },
  };
  const nextCache = {
    unstable_cache(fn, keys, options) {
      assert.equal(options.revalidate, 86400);
      assert.deepEqual(options.tags, ["public-catalog"]);
      return async (...args) => {
        const key = JSON.stringify([keys, args]);
        if (!entries.has(key)) entries.set(key, await fn(...args));
        return entries.get(key);
      };
    },
    revalidateTag(tag, options) {
      assert.equal(tag, "public-catalog");
      assert.deepEqual(options, { expire: 0 });
      entries.clear();
    },
  };
  const modules = {};
  function load(path) {
    if (modules[path]) return modules[path];
    const compiledModule = { exports: {} };
    const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText;
    const require = (name) => {
      if (name === "server-only") return {};
      if (name === "react") return { cache: (fn) => fn };
      if (name === "next/cache") return nextCache;
      if (name === "@/lib/supabase/server") return server;
      if (name === "@/lib/supabase/env")
        return {
          publicSupabaseEnv: () => ({
            url: `https://${environment}.supabase.co`,
            key: "public-key",
          }),
        };
      if (name === "./cache") return load("src/lib/catalog/cache.ts");
      if (name === "./dto") return { catalogDto: (row) => row };
      return loadLocalTypeScript(name.replace("@/", "src/") + ".ts");
    };
    new Script(
      `(function(require,module,exports){${compiled}\n})`,
    ).runInThisContext()(require, compiledModule, compiledModule.exports);
    modules[path] = compiledModule.exports;
    return compiledModule.exports;
  }
  return {
    queries: load("src/lib/catalog/queries.ts"),
    invalidate: load("src/lib/catalog/cache.ts").invalidatePublicCatalog,
    calls,
    setVersion: (value) => {
      version = value;
    },
    setFail: (value) => {
      fail = value;
    },
    setEnvironment: (value) => {
      environment = value;
    },
  };
}

test("whole public catalog is cached across reads, preserving requested order and duplicates", async () => {
  const { queries, calls } = setup();
  assert.equal((await queries.getPublicCatalog()).length, 11);
  assert.equal(calls.length, 3);
  assert.deepEqual(
    (await queries.getCatalogByIds(["9", "1", "9", "missing"])).map(
      (p) => p.id,
    ),
    ["9", "1", "9"],
  );
  assert.equal(calls.length, 3);
  await assert.rejects(queries.getCatalogByIds(Array(101).fill("1")), /batch/);
});

test("invalidation refreshes all catalog pages and search entries", async () => {
  const { queries, invalidate, setVersion, calls } = setup();
  await queries.getPublicCatalog();
  assert.equal(
    (await queries.searchPublicCatalog({ p_query: "esp32" })).ids[0],
    "1",
  );
  const count = calls.length;
  await queries.searchPublicCatalog({ p_query: "esp32" });
  assert.equal(calls.length, count);
  setVersion(2);
  invalidate();
  assert.equal((await queries.getPublicCatalog())[0].version, 2);
  assert.equal(
    (await queries.searchPublicCatalog({ p_query: "esp32" })).ids[0],
    "2",
  );
});

test("database failures are retried and never cached as empty results", async () => {
  const { queries, setFail } = setup();
  setFail(true);
  await assert.rejects(queries.getPublicCatalog(), /danh mục/);
  await assert.rejects(
    queries.searchPublicCatalog({ p_query: "x" }),
    /danh mục/,
  );
  setFail(false);
  assert.equal((await queries.getPublicCatalog()).length, 11);
  assert.equal((await queries.searchPublicCatalog({ p_query: "x" })).total, 1);
});

test("search arguments and Supabase environments have separate cache entries", async () => {
  const { queries, setVersion, setEnvironment } = setup();
  assert.deepEqual((await queries.searchPublicCatalog({ p_query: "a" })).ids, [
    "1",
  ]);
  setVersion(2);
  assert.deepEqual((await queries.searchPublicCatalog({ p_query: "b" })).ids, [
    "2",
  ]);
  setEnvironment("two");
  assert.deepEqual((await queries.searchPublicCatalog({ p_query: "a" })).ids, [
    "2",
  ]);
});
