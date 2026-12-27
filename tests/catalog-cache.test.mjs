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
  const products = Array.from({ length: 3 }, (_, i) => ({
    id: String(i),
    slug: `product-${i}`,
    name: `Product ${i}`,
  }));
  const server = {
    createPublicSupabase() {
      return {
        from(table) {
          assert.equal(table, "products");
          return {
            select() {
              return this;
            },
            in(column, ids) {
              assert.equal(column, "id");
              calls.push([table, ids]);
              return Promise.resolve({
                data: products
                  .filter((p) => ids.includes(p.id))
                  .map((p) => ({ ...p, version })),
                error: fail ? { message: "offline" } : null,
              });
            },
          };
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
      assert.equal(options.revalidate, 300);
      assert.deepEqual(options.tags, ["public-catalog", "public-catalog-inventory"]);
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

const featured = { id: "featured", slug: "featured" };
const sensors = { id: "sensors", slug: "sensors" };

test("product batches preserve requested order and duplicates and skip missing IDs", async () => {
  const { queries, calls } = setup();
  const ids = ["2", "0", "2", "missing"];
  assert.deepEqual(
    (await queries.getCatalogByIds(ids)).map((p) => p.id),
    ["2", "0", "2"],
  );
  assert.deepEqual(await queries.getCatalogByIds([]), []);
  await assert.rejects(queries.getCatalogByIds(Array(101).fill("1")), /batch/);
  assert.deepEqual(calls, [["products", ids]]);
});

test("catalog invalidation refreshes cached shelf rankings", async () => {
  const { queries, invalidate, setVersion, calls } = setup();
  const first = await queries.loadHomeShelves(featured, sensors);
  assert.equal(first.products[0].id, "1");
  assert.equal(first.sensorProducts[0].id, "1");
  setVersion(2);
  const cached = await queries.loadHomeShelves(featured, sensors);
  assert.equal(cached.products[0].id, "1");
  assert.equal(cached.sensorProducts[0].id, "1");
  assert.equal(cached.products[0].version, 2);
  assert.equal(calls.filter(([name]) => name === "catalog_search").length, 2);
  invalidate();
  const refreshed = await queries.loadHomeShelves(featured, sensors);
  assert.equal(refreshed.products[0].id, "2");
  assert.equal(refreshed.sensorProducts[0].id, "2");
});

test("database failures are retried and never cached as empty results", async () => {
  const { queries, setFail } = setup();
  setFail(true);
  await assert.rejects(queries.getCatalogByIds(["1"]), /danh mục/);
  await assert.rejects(
    queries.loadHomeShelves(featured),
    /danh mục/,
  );
  setFail(false);
  assert.equal((await queries.loadHomeShelves(featured)).products[0].id, "1");
});

test("shelf search arguments and Supabase environments have separate cache entries", async () => {
  const { queries, setVersion, setEnvironment } = setup();
  assert.equal((await queries.loadHomeShelves(featured)).products[0].id, "1");
  setVersion(2);
  assert.equal((await queries.loadHomeShelves(sensors)).products[0].id, "2");
  assert.equal((await queries.loadHomeShelves(featured)).products[0].id, "1");
  setEnvironment("two");
  assert.equal((await queries.loadHomeShelves(featured)).products[0].id, "2");
  assert.deepEqual((await queries.searchPublicCatalog({ p_query: "esp32" })).ids, ["2"]);
  setVersion(1);
  assert.deepEqual((await queries.searchPublicCatalog({ p_query: "esp32" })).ids, ["1"]);
});
