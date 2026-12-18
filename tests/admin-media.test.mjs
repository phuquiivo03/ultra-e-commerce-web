import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadServer } from "./admin-orders/load-server.mjs";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const productId = randomUUID();
const imageId = randomUUID();
const otherProductId = randomUUID();
const path = `admin/${productId}/${randomUUID()}.webp`;
const storageUrl = (path) => `https://project.supabase.co/storage/v1/object/public/product-images/${path}`;

class AuthorizationError extends Error {
  constructor(status) { super("FORBIDDEN"); this.status = status; }
}

const security = loadServer("src/lib/server/security.ts", {
  "next/headers": {},
  "@/lib/auth/authorization": { AuthorizationError },
  "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
  "./runtime-policy": loadLocalTypeScript("src/lib/server/runtime-policy.ts"),
});

function harness(options = {}) {
  const images = [{ id: imageId, product_id: productId, url: storageUrl(path), alt_text: "", sort_order: 0 }, ...(options.extraImages ?? [])];
  if (options.url) images[0].url = options.url;
  const calls = { permissions: [], removed: [], audit: [], revalidated: [], expired: [], database: 0 };
  const client = {
    from(table) {
      if (table === "admin_audit_logs") return { insert: async (row) => { calls.audit.push(row); return { error: null }; } };
      assert.equal(table, "product_images");
      calls.database++;
      let deleting = false;
      const filters = [];
      const query = {
        delete() { deleting = true; return query; },
        select() { return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        limit() { return query; },
        async maybeSingle() {
          if (deleting && options.databaseError) return { data: null, error: { code: "42501" } };
          const index = images.findIndex((image) => filters.every(([key, value]) => image[key] === value));
          const data = index < 0 ? null : { ...images[index] };
          if (deleting && index >= 0) images.splice(index, 1);
          return { data, error: null };
        },
      };
      return query;
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "product-images");
        return {
          getPublicUrl: (path) => ({ data: { publicUrl: storageUrl(path) } }),
          remove: async (paths) => {
            calls.removed.push(...paths);
            return { error: options.storageError ? new Error("Storage unavailable") : null };
          },
        };
      },
    },
  };
  const { DELETE } = loadServer("src/app/api/admin/media/route.ts", {
    "next/server": { NextResponse: { json: Response.json } },
    "@/lib/catalog/cache": { invalidatePublicCatalog: () => calls.expired.push("public-catalog") },
    "next/cache": { revalidatePath: (...args) => calls.revalidated.push(args) },
    "@/lib/auth/authorization": {
      requirePermission: async (permission) => {
        calls.permissions.push(permission);
        if (options.denied) throw new AuthorizationError(options.denied);
        return { user: { id: "admin" } };
      },
    },
    "@/lib/supabase/server": { createPrivilegedSupabase: () => client },
    "@/lib/admin/media-processing": {},
    "@/lib/server/security": security,
  });
  return {
    images, calls,
    remove: (body = { productId, imageId }, origin = "http://localhost") => DELETE(new Request("http://localhost/api/admin/media", {
      method: "DELETE",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    })),
  };
}

test("deleting an uploaded image persists removal, cleans Storage, audits and invalidates pages", async () => {
  const h = harness();
  const response = await h.remove();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: imageId });
  assert.equal(h.images.length, 0);
  assert.deepEqual(h.calls.expired, ["public-catalog"]);
  assert.deepEqual(h.calls.permissions, ["media.manage"]);
  assert.deepEqual(h.calls.removed, [path]);
  assert.equal(h.calls.audit[0].action, "product.image_deleted");
  assert.equal(h.calls.audit[0].before_data.id, imageId);
  assert.ok(h.calls.revalidated.some(([page]) => page === `/admin/products/${productId}/edit`));
  assert.ok(h.calls.revalidated.some(([page, type]) => page === "/products" && type === "layout"));
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("image deletion rejects untrusted origins, invalid IDs, and unauthorized users before mutation", async () => {
  for (const denied of [401, 403]) {
    const h = harness({ denied });
    assert.equal((await h.remove()).status, denied);
    assert.equal(h.images.length, 1);
    assert.equal(h.calls.database, 0);
  }
  const h = harness();
  assert.equal((await h.remove(undefined, "https://untrusted.invalid")).status, 403);
  assert.equal((await h.remove({ productId, imageId: "bad-id" })).status, 400);
  assert.equal(h.calls.database, 0);
});

test("deletion cannot remove another product's image and handles missing images", async () => {
  const h = harness();
  for (const body of [{ productId: otherProductId, imageId }, { productId, imageId: randomUUID() }]) {
    assert.equal((await h.remove(body)).status, 404);
    assert.equal(h.images.length, 1);
    assert.equal(h.calls.removed.length, 0);
    assert.equal(h.calls.audit.length, 0);
  }
});

test("a failed database deletion leaves the image and stored file intact", async () => {
  const h = harness({ databaseError: true });
  assert.equal((await h.remove()).status, 409);
  assert.equal(h.images.length, 1);
  assert.equal(h.calls.removed.length, 0);
  assert.deepEqual(h.calls.expired, []);
  assert.equal(h.calls.audit.length, 0);
});

test("external, shared and other product URLs never delete a Storage object", async () => {
  for (const url of [
    "https://external.invalid/image.webp",
    storageUrl(`admin/${otherProductId}/${randomUUID()}.webp`),
    storageUrl(`admin/${productId}/../shared.webp`),
    storageUrl(`catalog/${randomUUID()}.webp`),
  ]) {
    const h = harness({ url });
    assert.equal((await h.remove()).status, 200);
    assert.equal(h.calls.removed.length, 0);
  }
  const h = harness({ extraImages: [{ id: randomUUID(), product_id: otherProductId, url: storageUrl(path) }] });
  assert.equal((await h.remove()).status, 200);
  assert.equal(h.images.length, 1);
  assert.equal(h.calls.removed.length, 0);
});

test("Storage cleanup failure still reports persisted deletion with a warning", async (t) => {
  t.mock.method(console, "error", () => {});
  const h = harness({ storageError: true });
  const response = await h.remove();
  assert.equal(response.status, 200);
  assert.match((await response.json()).warning, /Storage/);
  assert.equal(h.images.length, 0);
});
