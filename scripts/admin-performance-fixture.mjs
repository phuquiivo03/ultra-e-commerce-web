// Isolated transport for the real Next production app. Never connects to a database.
import { createServer } from "node:http";
export const fixturePort = 4319;
export const appPort = 4318;
export const origin = `http://127.0.0.1:${appPort}`;
export const actor = "10000000-0000-4000-8000-000000000001";
const jwt = (role) => [
  { alg: "HS256", typ: "JWT" },
  { sub: actor, role, aud: "authenticated", iss: `http://127.0.0.1:${fixturePort}/auth/v1`, exp: 4102444800, iat: 1796774400 },
].map((v) => Buffer.from(JSON.stringify(v)).toString("base64url")).join(".") + ".fixture-signature";
export const fixtureEnv = {
  MACHMO_ENV: "local", NEXT_PUBLIC_CATALOG_SOURCE: "database",
  MACHMO_SITE_ORIGIN: origin, MACHMO_DIST_DIR: ".next-machmo-v2-admin-performance",
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${fixturePort}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
  SUPABASE_SERVICE_ROLE_KEY: jwt("service_role"),
};
export const user = { id: actor, aud: "authenticated", role: "authenticated", email: "fixture@example.invalid", app_metadata: { provider: "email" }, user_metadata: { full_name: "Admin fixture" }, created_at: "2026-12-01T00:00:00Z" };
export const cookie = {
  name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify({ access_token: jwt("authenticated"), refresh_token: "fixture-refresh", token_type: "bearer", expires_at: 4102444800, expires_in: 3600, user })).toString("base64url"),
  domain: "127.0.0.1", path: "/", httpOnly: false, secure: false, sameSite: "Lax",
};
const category = { id: "20000000-0000-4000-8000-000000000001", name: "Fixture category", slug: "fixture", parent_id: null, is_active: true };
const brand = { id: "30000000-0000-4000-8000-000000000001", name: "Fixture brand", slug: "fixture", website_url: null };
export const products = Array.from({ length: 24 }, (_, i) => ({ id: `40000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, name: `Fixture product ${i + 1}`, sku: `TEST-${i + 1}`, slug: `fixture-${i + 1}`, category_id: category.id, brand_id: brand.id, status: "draft", specs: {}, description: "Synthetic benchmark record", in_stock: true, price_from: 10000, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", brands: { name: brand.name }, categories: { name: category.name }, product_images: [], product_documents: [], product_variants: [] }));
const orders = Array.from({ length: 24 }, (_, i) => ({ id: `50000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, lookup_code: `MM-FIXTURE-${i + 1}`, customer_name: `Fixture customer ${i + 1}`, phone: "0901234567", is_guest: true, total: 10000, payment_method: "cod", payment_status: "pending", status: "new", version: 0, inventory_status: "deducted", item_count: 1, quantity: 1, created_at: "2026-12-01T00:00:00Z" }));
const requests = Array.from({ length: 24 }, (_, i) => ({ id: `60000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, request_code: `SRC-FIXTURE-${i + 1}`, product_name: `Fixture component ${i + 1}`, description: "", customer_name: "Fixture customer", customer_phone: "0901234567", quantity: 1, status: "new", source: "direct", images: [], created_at: "2026-12-01T00:00:00Z" }));
export async function startFixture() {
  const calls = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${fixturePort}`);
    let body = ""; for await (const chunk of req) body += chunk;
    const input = body ? JSON.parse(body) : {};
    calls.push({ path: url.pathname, at: Date.now() });
    await new Promise((resolve) => setTimeout(resolve, 80));
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "authorization,apikey,x-client-info,content-type,x-supabase-api-version");
    if (req.method === "OPTIONS") { res.end(); return; }
    let result = [];
    if (url.pathname === "/auth/v1/user") result = user;
    else if (url.pathname.endsWith("/has_permission")) result = true;
    else if (url.pathname.endsWith("/sourcing_new_count")) result = 24;
    else if (url.pathname.endsWith("/admin_order_list")) {
      const filters = input.p_filters ?? {}, page = filters.page ?? 1, size = filters.pageSize ?? 20;
      const rows = orders.filter((o) => (!filters.status || o.status === filters.status) && (!input.p_search || o.customer_name.includes(input.p_search)));
      result = { orders: rows.slice((page - 1) * size, page * size), total: rows.length, counts: { all: 24, new: 24, confirmed: 0, packing: 0, shipping: 0, delivered: 0, cancelled: 0 }, stats: { created_today: 24, new: 24, confirmed: 0, packing: 0, shipping: 0, delivered_today: 0, delivered_unknown: 0 }, shippingMethods: [] };
    } else if (url.pathname.endsWith("/admin_sourcing_list")) {
      const page = input.p_filters?.page ?? 1;
      result = { requests: requests.slice((page - 1) * 20, page * 20), total: 24, staff: [], stats: { new: 24, processing: 0, quoted: 0, accepted: 0 } };
    } else if (url.pathname === "/rest/v1/products") {
      result = products;
      const range = req.headers.range?.split("-").map(Number);
      if (range) result = result.slice(range[0], range[1] + 1);
      const offset = Number(url.searchParams.get("offset") ?? 0), limit = Number(url.searchParams.get("limit") ?? 24);
      result = result.slice(offset, offset + limit);
      res.setHeader("Content-Range", `0-${result.length - 1}/24`);
    } else if (url.pathname === "/rest/v1/categories") result = [category];
    else if (url.pathname === "/rest/v1/brands") result = [brand];
    res.end(req.method === "HEAD" ? undefined : JSON.stringify(result));
  });
  await new Promise((resolve) => server.listen(fixturePort, "127.0.0.1", resolve));
  return { server, calls };
}
