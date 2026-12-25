import assert from "node:assert/strict";

const base = process.env.CATALOG_BASE_URL ?? "http://127.0.0.1:3108";
const detailPath = process.env.CATALOG_ISR_DETAIL;
assert.match(detailPath ?? "", /^\/products\/[^/]+\/[^/]+$/, "Set CATALOG_ISR_DETAIL to a published product path");
const categoryPath = detailPath.slice(0, detailPath.lastIndexOf("/"));

async function request(path, options) {
  return fetch(new URL(path, base), { redirect: "manual", ...options });
}

for (const path of ["/", "/products", categoryPath, detailPath]) {
  const first = await request(path);
  assert.equal(first.status, 200, path);
  await first.arrayBuffer();
  const warm = await request(path);
  assert.equal(warm.status, 200, path);
  assert.equal(warm.headers.get("x-nextjs-cache"), "HIT", path);
  assert.match(warm.headers.get("cache-control") ?? "", /s-maxage=\d+/, path);
  assert.equal(warm.headers.get("set-cookie"), null, path);
  await warm.arrayBuffer();
}

const query = "isr-smoke-no-matching-product";
for (const path of ["/", "/products", categoryPath]) {
  const filtered = await request(`${path}?q=${query}`);
  assert.equal(filtered.status, 200, path);
  assert.match(filtered.headers.get("cache-control") ?? "", /no-store/, path);
  assert.ok((await filtered.text()).includes(query), path);
  const warm = await request(path);
  assert.equal(warm.headers.get("x-nextjs-cache"), "HIT", path);
  assert.ok(!(await warm.text()).includes(query), path);
}

const forged = await request("/products", { headers: { "x-storefront-filter": "1" } });
assert.equal(forged.headers.get("x-nextjs-cache"), "HIT");
await forged.arrayBuffer();

const profile = await request("/api/account/profile");
assert.equal(profile.status, 200);
assert.match(profile.headers.get("cache-control") ?? "", /private.*no-store/);
assert.deepEqual(await profile.json(), { customer: null });

assert.equal((await request("/storefront-filter/products?q=test")).status, 404);
console.log("Storefront ISR, filtered routes and anonymous account response passed.");
