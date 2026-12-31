import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { loadLocalTypeScript } from "../tests/load-typescript.mjs";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";

const env = await cloudEnvironment();
const db = await connectCloud(env);
const checks = [];
const ids = Object.fromEntries(["customer", "admin", "product_manager", "inventory_manager", "category", "product", "variant"].map(name => [name, randomUUID()]));
const all = ["admin.access", "products.read", "products.create", "products.update", "products.publish", "products.hide", "products.duplicate", "products.delete", "products.pricing.manage", "inventory.manage", "categories.manage", "brands.manage", "specifications.manage", "media.manage", "roles.manage", "vouchers.manage", "articles.manage", "orders.read", "orders.create_store", "orders.confirm", "orders.pack", "orders.ship", "orders.complete", "orders.cancel", "orders.notes.read", "orders.notes.manage", "orders.payment.manage", "orders.activity.read", ...loadLocalTypeScript("src/lib/admin/orders/operations.ts").p1Permissions];
const matrix = {
  admin: all,
  product_manager: all.filter(p => !p.startsWith("orders.") && !["products.delete", "products.pricing.manage", "inventory.manage", "roles.manage", "vouchers.manage", "articles.manage"].includes(p)),
  inventory_manager: ["admin.access", "products.read", "inventory.manage"],
  customer: [],
};
const check = async (name, fn) => { await fn(); checks.push(name); console.log(`PASS ${name}`); };
async function actor(name, fn) {
  await db.query(`set local role ${name === "anon" ? "anon" : "authenticated"}`);
  const sub = ids[name] ?? "";
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)", [sub, JSON.stringify({ sub, role: name === "anon" ? "anon" : "authenticated", app_metadata: { role: "admin" }, user_metadata: { role: "admin" } })]);
  try { return await fn(); } finally { await db.query("reset role"); }
}
async function denied(sql, params = [], pattern = /permission denied|row-level security|FORBIDDEN/) {
  await db.query("savepoint expected_denial");
  let error;
  try { await db.query(sql, params); } catch (caught) { error = caught; }
  await db.query("rollback to savepoint expected_denial");
  assert.ok(error, "Expected the operation to fail");
  assert.match(error.message, pattern);
}
const has = async permission => (await db.query("select public.has_permission($1) allowed", [permission])).rows[0].allowed;
try {
  await db.query("begin");
  await db.query("set local lock_timeout='10s'");
  await db.query("set local statement_timeout='30s'");
  for (const name of Object.keys(matrix)) {
    await db.query("insert into auth.users(id,email) values($1,$2)", [ids[name], `rbac-sql-${ids[name]}@example.invalid`]);
    if (name !== "customer") await db.query("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name=$2", [ids[name], name]);
  }
  await db.query("insert into public.categories(id,slug,name,is_active) values($1,$2,'RBAC rollback fixture',true)", [ids.category, `rbac-${ids.category}`]);
  await db.query("insert into public.products(id,slug,name,category_id,status,is_genuine,data_verified) values($1,$2,'RBAC rollback product',$3,'draft',null,true)", [ids.product, `rbac-${ids.product}`, ids.category]);
  await db.query("insert into public.product_variants(id,product_id,name,price,stock,is_default) values($1,$2,'RBAC variant',1000,7,true)", [ids.variant, ids.product]);

  await check("RLS, read-only client grants and private function ACLs", async () => {
    for (const table of ["roles", "permissions", "role_permissions", "user_roles"]) {
      assert.equal((await db.query("select relrowsecurity from pg_class where oid=$1::regclass", [`public.${table}`])).rows[0].relrowsecurity, true);
      for (const role of ["anon", "authenticated", "service_role"]) for (const privilege of ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"])
        assert.equal((await db.query("select has_table_privilege($1,$2,$3) allowed", [role, `public.${table}`, privilege])).rows[0].allowed, false);
    }
    const functions = (await db.query("select p.proname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname in ('has_permission','publish_product')")).rows;
    assert.equal(functions.length, 3);
    assert.equal(functions.filter(f => f.prosecdef).length, 1);
    assert.ok(functions.every(f => f.proconfig.includes('search_path=""')));
    const exposed = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname not in ('publish_product','admin_save_product','admin_mutate_order','admin_order_history','admin_order_detail','admin_create_store_order','admin_store_order_catalog','admin_order_list','admin_order_operations','admin_bulk_order_item','admin_order_p1','admin_order_documents','admin_order_export','admin_submit_order_packing','customer_sourcing_list','admin_sourcing_list','admin_sourcing_detail','admin_sourcing_image','sourcing_new_count','admin_mutate_sourcing','manage_vouchers') and has_function_privilege('authenticated',p.oid,'EXECUTE')")).rows;
    assert.deepEqual(exposed, []);
  });
  await check("anonymous cannot inspect RBAC or execute publisher", () => actor("anon", async () => {
    await denied("select * from public.user_roles");
    await denied("select public.has_permission('admin.access')");
    await denied("select public.publish_product($1)", [ids.product]);
  }));
  for (const [name, expected] of Object.entries(matrix)) await check(`${name}: exact permission matrix from current identity`, () => actor(name, async () => {
    for (const permission of all) assert.equal(await has(permission), expected.includes(permission), `${name}/${permission}`);
    assert.equal(await has("unknown.permission"), false);
  }));
  await check("customers cannot self-assign, edit roles, permissions or mappings", () => actor("customer", async () => {
    await denied("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'", [ids.customer]);
    await denied("update public.user_roles set user_id=$1", [ids.customer]);
    await denied("delete from public.user_roles");
    await denied("insert into public.roles(name) values('owner')");
    await denied("update public.permissions set name='hijacked'");
    await denied("insert into public.role_permissions select r.id,p.id from public.roles r cross join public.permissions p");
    assert.equal(await has("admin.access"), false, "Forged user/app metadata must have no effect");
    assert.equal((await db.query("select * from public.user_roles")).rowCount, 0);
  }));
  await check("assignments remain private between users", () => actor("product_manager", async () => {
    const rows = (await db.query("select user_id from public.user_roles")).rows;
    assert.deepEqual(rows.map(r => r.user_id), [ids.product_manager]);
  }));
  await check("product managers cannot change stock or bypass pricing/publication with products.update", () => actor("product_manager", async () => {
    await denied("update public.product_variants set stock=999 where id=$1", [ids.variant]);
    await denied("update public.product_variants set price=1 where id=$1", [ids.variant]);
    await denied("update public.products set status='active' where id=$1", [ids.product]);
    await denied("insert into public.price_tiers(variant_id,min_qty,price) values($1,2,1)", [ids.variant]);
  }));
  await check("inventory managers cannot publish via RPC, private helper or direct REST-equivalent SQL", () => actor("inventory_manager", async () => {
    await denied("select public.publish_product($1)", [ids.product]);
    await denied("select private.publish_product($1)", [ids.product]);
    await denied("update public.products set status='active' where id=$1", [ids.product]);
  }));
  await check("admin and product manager can publish verified products without changing price or inventory", async () => {
    for (const name of ["admin", "product_manager"]) await actor(name, () => db.query("select public.publish_product($1)", [ids.product]));
    assert.deepEqual((await db.query("select p.status,v.price::int,v.stock from public.products p join public.product_variants v on v.product_id=p.id where p.id=$1", [ids.product])).rows[0], { status: "active", price: 1000, stock: 7 });
  });
  await check("customers cannot publish or modify product, price or inventory", () => actor("customer", async () => {
    await denied("select public.publish_product($1)", [ids.product]);
    await denied("update public.products set name='unauthorized' where id=$1", [ids.product]);
    await denied("update public.product_variants set price=1 where id=$1", [ids.variant]);
    await denied("update public.product_variants set stock=999 where id=$1", [ids.variant]);
  }));
  await check("publication fails for unverified products", async () => {
    await db.query("update public.products set data_verified=false where id=$1", [ids.product]);
    await actor("admin", () => denied("select public.publish_product($1)", [ids.product], /PRODUCT_DATA_NOT_VERIFIED/));
    await db.query("update public.products set data_verified=true where id=$1", [ids.product]);
  });
  await check("revocation is immediate using unchanged JWT identity and admin metadata", async () => {
    await db.query("delete from public.user_roles where user_id=$1", [ids.admin]);
    await actor("admin", async () => {
      assert.equal(await has("admin.access"), false);
      await denied("select public.publish_product($1)", [ids.product]);
    });
  });
  await check("removing a permission mapping revokes access without token refresh", async () => {
    await db.query("savepoint revoke_mapping");
    await db.query("delete from public.role_permissions where role_id=(select id from public.roles where name='product_manager') and permission_id=(select id from public.permissions where name='products.publish')");
    await actor("product_manager", async () => {
      assert.equal(await has("admin.access"), true);
      assert.equal(await has("products.publish"), false);
      await denied("select public.publish_product($1)", [ids.product]);
    });
    await db.query("rollback to savepoint revoke_mapping");
  });
  await check("restrictive RLS prevents escalation even with accidental permissive policies and write grants", async () => {
    await db.query("savepoint accidental_grants");
    await db.query("grant all on public.user_roles to authenticated; create policy rbac_test_permissive on public.user_roles for all to authenticated using(true) with check(true)");
    await actor("customer", async () => {
      await denied("insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'", [ids.customer]);
      assert.equal((await db.query("update public.user_roles set user_id=$1", [ids.customer])).rowCount, 0);
      assert.equal((await db.query("delete from public.user_roles")).rowCount, 0);
      assert.equal((await db.query("select * from public.user_roles")).rowCount, 0);
    });
    await db.query("rollback to savepoint accidental_grants");
  });
  await check("catalog Storage writes remain closed to browser roles including administrators", async () => {
    const policies = (await db.query("select cmd,permissive,qual,with_check from pg_policies where schemaname='storage' and policyname like 'machmo_catalog_storage_no_user_%'")).rows;
    assert.equal(policies.length, 3);
    assert.ok(policies.every(p => p.permissive === "RESTRICTIVE"));
    await actor("admin", () => denied("insert into storage.objects(bucket_id,name) values('product-images','rbac-denied.png')"));
  });
  // Exercise the real bootstrap body inside this rollback-only transaction.
  const bootstrap = (await readFile("scripts/bootstrap-admin.sql", "utf8")).replace(/^begin;$/m, "").replace(/^commit;$/m, "");
  await check("manual bootstrap accepts UUID/email and repeated assignment stays unique", async () => {
    await db.query("select set_config('machmo.bootstrap_admin',$1,true)", [ids.customer]);
    await db.query(bootstrap);
    await db.query("select set_config('machmo.bootstrap_admin',$1,true)", [`RBAC-SQL-${ids.customer}@EXAMPLE.INVALID`]);
    await db.query(bootstrap);
    assert.equal((await db.query("select count(*)::int n from public.user_roles where user_id=$1", [ids.customer])).rows[0].n, 1);
  });
  await check("bootstrap explicitly rejects missing target, user and admin role", async () => {
    await db.query("select set_config('machmo.bootstrap_admin','',true)");
    await denied(bootstrap, [], /BOOTSTRAP_TARGET_REQUIRED/);
    await db.query("select set_config('machmo.bootstrap_admin',$1,true)", [randomUUID()]);
    await denied(bootstrap, [], /BOOTSTRAP_USER_NOT_FOUND/);
    await db.query("savepoint missing_admin");
    await db.query("delete from public.roles where name='admin'");
    await db.query("select set_config('machmo.bootstrap_admin',$1,true)", [ids.customer]);
    await denied(bootstrap, [], /BOOTSTRAP_ADMIN_ROLE_NOT_FOUND/);
    await db.query("rollback to savepoint missing_admin");
  });
  await db.query("set constraints all immediate");
  await db.query("rollback");
  assert.equal((await db.query("select count(*)::int n from auth.users where id=any($1::uuid[])", [Object.values(ids)])).rows[0].n, 0);
  const report = { project: env.SUPABASE_EXPECTED_PROJECT_REF, passed: checks.length, checks, rolledBack: true };
  await mkdir("artifacts/database", { recursive: true });
  await writeFile("artifacts/database/rbac-sql.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: checks.length, rolledBack: true }));
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}
