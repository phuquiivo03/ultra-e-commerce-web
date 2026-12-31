import assert from "node:assert/strict";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
const url =
  process.env.MACHMO_TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:56322/postgres";
const host = new URL(url);
if (
  !["127.0.0.1", "localhost"].includes(host.hostname) ||
  !["56322", "56332"].includes(host.port)
)
  throw Error("Integration tests require an isolated local VOLT Store database");
const db = new pg.Client({ connectionString: url });
await db.connect();
const checks = [];
const hash = (value) => createHash("sha256").update(value).digest("hex");
const query = (sql, params = []) => db.query(sql, params);
async function check(name, fn) {
  await fn();
  checks.push(name);
  console.log(`PASS ${name}`);
}
async function expectError(fn, expected) {
  await query("savepoint expected_error");
  let failure;
  try {
    await fn();
  } catch (e) {
    failure = e;
  }
  await query("rollback to savepoint expected_error");
  assert.ok(failure, `Expected ${expected}`);
  assert.match(failure.message, expected);
}
async function role(name, user, fn) {
  await query(`set local role ${name}`);
  await query("select set_config('request.jwt.claim.sub',$1,true)", [
    user ?? "",
  ]);
  try {
    return await fn();
  } finally {
    await query("reset role");
  }
}
const cat = randomUUID(),
  child = randomUUID(),
  product = randomUUID(),
  v1 = randomUUID(),
  v2 = randomUUID(),
  shipping = randomUUID(),
  userA = randomUUID(),
  userB = randomUUID();
const scope = hash(randomBytes(32)),
  proof = hash(randomBytes(32));
function request(overrides = {}) {
  return {
    idempotencyKey: randomUUID(),
    items: [{ variantId: v1, quantity: 2 }],
    name: "Local integration test",
    phone: "0900000000",
    email: "",
    city: "test",
    ward: "Test ward",
    address: "Test only address",
    note: "",
    shippingMethodId: shipping,
    paymentMethod: "bank_transfer",
    expectedTotal: 27000,
    ...overrides,
  };
}
const testBank = { bankBin: "970418", bankName: "BIDV", accountNumber: "7110428482", accountName: "TEST ACCOUNT ONLY", zaloUrl: "https://zalo.me/test-fixture" };
async function create(
  requestBody,
  actor = null,
  guest = scope,
  guestProof = proof,
  allow = true,
  client = db,
) {
  return (
    await client.query(
      "select public.create_order($1::jsonb,$2::uuid,$3,$4,$5,$6::jsonb) result",
      [JSON.stringify(requestBody), actor, guest, guestProof, allow, JSON.stringify(testBank)],
    )
  ).rows[0].result;
}
async function lookup(code, actor = null, guest = scope, guestProof = null) {
  return (
    await query("select public.get_order($1,$2,$3,$4) result", [
      code,
      actor,
      guest,
      guestProof,
    ])
  ).rows[0].result;
}
async function cancel(code, actor = null, guest = scope) {
  return (
    await query("select public.cancel_order($1,$2,$3,null) result", [
      code,
      actor,
      guest,
    ])
  ).rows[0].result;
}
async function fixture(client = db) {
  await client.query(
    "insert into public.categories(id,slug,name,is_active) values($1,$2,'Integration test',true)",
    [cat, `test-${cat}`],
  );
  await client.query(
    "insert into public.categories(id,slug,name,parent_id) values($1,$2,'Child test',$3)",
    [child, `test-${child}`, cat],
  );
  await client.query(
    "insert into public.spec_definitions(category_id,key,label,data_type) values($1,'signal','Signal','text')",
    [cat],
  );
  await client.query(
    "insert into public.products(id,slug,name,category_id,status,is_genuine,data_verified) values($1,$2,'Integration product',$3,'active',null,true)",
    [product, `test-${product}`, child],
  );
  await client.query(
    "insert into public.product_variants(id,product_id,name,mpn,price,stock,is_default,specs) values($1,$3,'A',$4,1000,20,true,'{\"signal\":\"A\"}'),($2,$3,'B',$5,2000,10,false,'{\"signal\":\"B\"}')",
    [v1, v2, product, `TEST-${v1}`, `TEST-${v2}`],
  );
  await client.query(
    "insert into public.price_tiers(variant_id,min_qty,price) values($1,3,900),($1,5,800)",
    [v1],
  );
  await client.query(
    "insert into public.shipping_methods(id,code,name,fee,is_active,is_test,regions) values($1,$2,'Test delivery',25000,true,true,array['test','hcm'])",
    [shipping, `test-${shipping}`],
  );
  await client.query("set constraints all immediate");
  await client.query("set constraints all deferred");
}
try {
  if (!process.env.MACHMO_TEST_SKIP_PGTAP)
    await check("pgTAP security contract", async () => {
      const sql = await readFile("supabase/tests/security.test.sql", "utf8");
      const results = await query(sql);
      const lines = results
        .flatMap((r) => r.rows)
        .flatMap((r) => Object.values(r));
      assert.ok(lines.some((l) => String(l).startsWith("ok 16")));
      assert.ok(
        !lines.some((l) => String(l).startsWith("not ok")),
        lines.join("\n"),
      );
    });
  await query("begin");
  await fixture();
  await query(
    "insert into auth.users(id,email,aud,role) values($1,$3,'authenticated','authenticated'),($2,$4,'authenticated','authenticated')",
    [
      userA,
      userB,
      `test-${userA}@example.invalid`,
      `test-${userB}@example.invalid`,
    ],
  );
  await check(
    "shared specifications support new categories and prefer inherited definitions",
    async () => {
      await query("savepoint shared_specs");
      const other = randomUUID();
      await query(
        "insert into public.spec_definitions(category_id,key,label,data_type,is_required) values(null,'signal','Shared signal','number',true)",
      );
      await query(
        "insert into public.categories(id,slug,name) values($1,$2,'Other category')",
        [other, `test-${other}`],
      );
      await role("anon", null, async () => {
        const result = await query(
          "select label from public.spec_definitions where category_id is null and key='signal'",
        );
        assert.equal(result.rows[0].label, "Shared signal");
      });
      await query("select private.validate_specs($1,'{\"signal\":7}')", [other]);
      await query("select private.validate_specs($1,'{\"signal\":\"A\"}')", [child]);
      await query("select private.validate_specs($1,'{}')", [child]);
      await expectError(
        () => query("select private.validate_specs($1,'{}')", [other]),
        /REQUIRED_SPEC_MISSING: signal/,
      );
      await expectError(
        () => query("insert into public.spec_definitions(key,label) values('signal','Duplicate')"),
        /spec_definitions_global_key_idx/,
      );
      const scoped = await query(
        "update public.spec_definitions set category_id=$1 where category_id is null and key='signal' returning id",
        [other],
      );
      const [{ id: definitionId }] = scoped.rows;
      await query("update public.spec_definitions set category_id=null where id=$1", [definitionId]);
      await query("select private.validate_specs($1,'{\"signal\":7}')", [other]);
      await query("rollback to savepoint shared_specs");
      await query("release savepoint shared_specs");
    },
  );
  await check(
    "same-variant AND filters and active-variant exclusion",
    async () => {
      await role("anon", null, async () => {
        const filters = { minPrice: "1500", selected: { signal: ["A"] } };
        let r = await query(
          "select public.catalog_search($1,$2::jsonb) result",
          [`test-${cat}`, JSON.stringify(filters)],
        );
        assert.equal(r.rows[0].result.total, 0);
        filters.selected.signal = ["B"];
        r = await query("select public.catalog_search($1,$2::jsonb) result", [
          `test-${cat}`,
          JSON.stringify(filters),
        ]);
        assert.equal(r.rows[0].result.total, 1);
      });
      await query(
        "update public.product_variants set is_active=false where id=$1",
        [v2],
      );
      await role("anon", null, async () => {
        const r = await query(
          "select public.catalog_search($1,$2::jsonb) result",
          [`test-${cat}`, JSON.stringify({ selected: { signal: ["B"] } })],
        );
        assert.equal(r.rows[0].result.total, 0);
      });
      await query(
        "update public.product_variants set is_active=true where id=$1",
        [v2],
      );
    },
  );
  await check(
    "typed numeric arrays filter correctly and reject mixed elements",
    async () => {
      await query(
        "insert into public.spec_definitions(category_id,key,label,data_type,unit) values($1,'test_numbers','Test numbers','number_array','V')",
        [cat],
      );
      await query(
        "update public.product_variants set specs=specs||$2::jsonb where id=$1",
        [v1, JSON.stringify({ test_numbers: [1, 2] })],
      );
      await query("set constraints all immediate");
      await query("set constraints all deferred");
      await role("anon", null, async () => {
        const r = await query(
          "select public.catalog_search($1,$2::jsonb) result",
          [
            `test-${cat}`,
            JSON.stringify({ selected: { test_numbers: ["2"] } }),
          ],
        );
        assert.equal(r.rows[0].result.total, 1);
      });
      await expectError(async () => {
        await query(
          "update public.product_variants set specs=$2::jsonb where id=$1",
          [v1, JSON.stringify({ signal: "A", test_numbers: [1, "2"] })],
        );
        await query("set constraints all immediate");
      }, /SPEC_ARRAY_ELEMENT_TYPE/);
    },
  );
  await check(
    "exact variant MPN search precedes trigram name search",
    async () => {
      await role("anon", null, async () => {
        const r = await query(
          "select public.catalog_search(null,'{}',$1) result",
          [`TEST-${v1}`],
        );
        assert.equal(r.rows[0].result.ids[0], product);
      });
    },
  );
  await check(
    "hidden ancestors fence unexpected permissive policies",
    async () => {
      await query(
        "create policy test_accidental_broad_read on public.products for select using(true)",
      );
      await query("update public.categories set is_active=false where id=$1", [
        cat,
      ]);
      await role("anon", null, async () => {
        for (const [table, column, id] of [
          ["products", "id", product],
          ["product_variants", "id", v1],
          ["categories", "id", child],
        ]) {
          const r = await query(
            `select id from public.${table} where ${column}=$1`,
            [id],
          );
          assert.equal(r.rowCount, 0);
        }
      });
      await query("update public.categories set is_active=true where id=$1", [
        cat,
      ]);
      await query("drop policy test_accidental_broad_read on public.products");
    },
  );
  await check(
    "catalog validation rejects unknown keys, invalid tiers, defaults, and unsupported units",
    async () => {
      for (const [sql, params, reason] of [
        [
          "update public.product_variants set specs='{\"unknown_key\":4}' where id=$1",
          [v1],
          /UNKNOWN_SPEC_KEY/,
        ],
        [
          "update public.price_tiers set price=1100 where variant_id=$1",
          [v1],
          /INVALID_PRICE_TIERS/,
        ],
        [
          "update public.product_variants set is_default=false where id=$1",
          [v1],
          /PUBLISH_ACTIVE_DEFAULT/,
        ],
        [
          "update public.products set selling_unit='unknown' where id=$1",
          [product],
          /PUBLISH_UNKNOWN_UNIT/,
        ],
        [
          "update public.products set is_genuine=true where id=$1",
          [product],
          /GENUINENESS_EVIDENCE/,
        ],
        [
          "update public.product_variants set specs='{\"signal\":12}' where id=$1",
          [v1],
          /SPEC_TYPE_MISMATCH/,
        ],
      ])
        await expectError(async () => {
          await query(sql, params);
          await query("set constraints all immediate");
        }, reason);
    },
  );
  await check("category cycle is rejected", async () => {
    await expectError(
      () =>
        query("update public.categories set parent_id=$1 where id=$2", [
          child,
          cat,
        ]),
      /CATEGORY_CYCLE/,
    );
  });
  await check(
    "authenticated review grants prevent impersonation and self-approval",
    async () => {
      await role("authenticated", userA, async () => {
        await expectError(
          () =>
            query(
              "insert into public.reviews(product_id,user_id,rating,is_approved) values($1,$2,5,true)",
              [product, userA],
            ),
          /permission denied/,
        );
        await expectError(
          () =>
            query(
              "insert into public.reviews(product_id,user_id,rating) values($1,$2,5)",
              [product, userB],
            ),
          /row-level security/,
        );
        await query(
          "insert into public.reviews(product_id,user_id,rating,comment) values($1,$2,5,'Local test review')",
          [product, userA],
        );
        assert.equal(
          (
            await query("select id from public.reviews where product_id=$1", [
              product,
            ])
          ).rowCount,
          0,
        );
      });
      assert.equal(
        (
          await query("select rating_count from public.products where id=$1", [
            product,
          ])
        ).rows[0].rating_count,
        0,
      );
    },
  );
  let first;
  const body = request({
    city: "hcm",
    items: [
      { variantId: v1, quantity: 1 },
      { variantId: v1, quantity: 1 },
    ],
  });
  await check(
    "checkout normalizes duplicate lines and snapshots product without SKU atomically",
    async () => {
      first = await create({ ...body, cityName: "Thành phố Hồ Chí Minh" });
      assert.equal(first.total, 27000);
      assert.equal(first.items.length, 1);
      assert.equal(first.items[0].quantity, 2);
      assert.equal(first.items[0].productId, product);
      assert.equal(first.items[0].sku, null);
      assert.equal(
        (
          await query("select stock from public.product_variants where id=$1", [
            v1,
          ])
        ).rows[0].stock,
        18,
      );
      assert.equal(first.paymentStatus, "pending");
      assert.ok(!("phone" in first));
      assert.ok(!("address" in first));
    },
  );
  await check(
    "identical retries return the same order; changed payload rejected",
    async () => {
      assert.equal((await create(body)).id, first.id);
      await expectError(
        () => create({ ...body, expectedTotal: 27001 }),
        /IDEMPOTENCY_PAYLOAD_CHANGED/,
      );
      assert.equal(
        (
          await query("select stock from public.product_variants where id=$1", [
            v1,
          ])
        ).rows[0].stock,
        18,
      );
    },
  );
  await check(
    "idempotency is scoped to authorized guest/user context",
    async () => {
      const other = await create(
        body,
        null,
        hash("second-test-guest"),
        hash("second-proof"),
      );
      assert.notEqual(other.id, first.id);
      assert.equal(await lookup(first.code, null, hash("wrong-session")), null);
      assert.equal(
        await lookup(first.code, null, null, hash("wrong-proof")),
        null,
      );
      const authorized = await lookup(first.code, null, null, proof);
      assert.equal(authorized.id, first.id);
      assert.equal(authorized.recipientName, body.name);
      assert.equal(authorized.phone, body.phone);
      assert.equal(authorized.address, "Test only address, Test ward, Thành phố Hồ Chí Minh");
      assert.equal(authorized.canCancel, true);
      assert.equal(authorized.shippingIsTest, true);
    },
  );
  await check(
    "authenticated A/B ownership, limited columns, and direct RPC/write denial",
    async () => {
      const own = await create(request(), userA);
      await role("authenticated", userA, async () => {
        assert.equal(
          (await query("select id from public.orders where id=$1", [own.id]))
            .rowCount,
          1,
        );
        await expectError(
          () => query("select phone from public.orders where id=$1", [own.id]),
          /permission denied/,
        );
      });
      await role("authenticated", userB, async () => {
        assert.equal(
          (await query("select id from public.orders where id=$1", [own.id]))
            .rowCount,
          0,
        );
        assert.equal(
          (
            await query("select id from public.order_items where order_id=$1", [
              own.id,
            ])
          ).rowCount,
          0,
        );
      });
      await role("anon", null, async () => {
        await expectError(() => create(request()), /permission denied/);
        await expectError(
          () =>
            query(
              "insert into public.orders(lookup_code,customer_name,phone,address,payment_method) values('TEST','x','0','x','cod')",
            ),
          /permission denied/,
        );
      });
    },
  );
  await check(
    "tampered expected total, insufficient stock, and production test shipping all roll back",
    async () => {
      const before = (
        await query("select stock from public.product_variants where id=$1", [
          v1,
        ])
      ).rows[0].stock;
      await expectError(
        () => create(request({ expectedTotal: 1 })),
        /PRICE_CHANGED/,
      );
      await expectError(
        () => create(request({ items: [{ variantId: v1, quantity: 9999 }] })),
        /INSUFFICIENT_STOCK/,
      );
      await expectError(
        () => create(request(), null, scope, proof, false),
        /SHIPPING_UNAVAILABLE/,
      );
      await expectError(
        () => create(request({ paymentMethod: "online" })),
        /PAYMENT_METHOD_UNSUPPORTED/,
      );
      assert.equal(
        (
          await query("select stock from public.product_variants where id=$1", [
            v1,
          ])
        ).rows[0].stock,
        before,
      );
    },
  );
  await check("tier boundaries use integer authoritative prices", async () => {
    for (const [quantity, price] of [
      [3, 900],
      [5, 800],
    ]) {
      const order = await create(
        request({
          items: [{ variantId: v1, quantity }],
          expectedTotal: 25000 + quantity * price,
        }),
      );
      assert.equal(order.items[0].unitPrice, price);
      await cancel(order.code);
    }
  });
  await check(
    "cancellation restores once, including after category deactivation",
    async () => {
      const before = (
        await query("select stock from public.product_variants where id=$1", [
          v1,
        ])
      ).rows[0].stock;
      await query("update public.categories set is_active=false where id=$1", [
        cat,
      ]);
      assert.equal((await cancel(first.code)).status, "cancelled");
      await cancel(first.code);
      const refreshed = await lookup(first.code, null, scope, proof);
      assert.equal(refreshed.status, "cancelled");
      assert.equal(refreshed.canCancel, false);
      assert.equal(
        (
          await query("select stock from public.product_variants where id=$1", [
            v1,
          ])
        ).rows[0].stock,
        before + 2,
      );
      await query("update public.categories set is_active=true where id=$1", [
        cat,
      ]);
    },
  );
  await check(
    "distributed rate limit fails closed after the allowed count",
    async () => {
      const bucket = `test:${randomUUID()}`;
      assert.equal(
        (await query("select public.consume_rate_limit($1,1,60) ok", [bucket]))
          .rows[0].ok,
        true,
      );
      assert.equal(
        (await query("select public.consume_rate_limit($1,1,60) ok", [bucket]))
          .rows[0].ok,
        false,
      );
    },
  );
  await query("rollback");
  // Concurrency uses only dedicated, newly-created test records; never reset a database.
  await query("begin");
  await fixture();
  await query("update public.product_variants set stock=6 where id=$1", [v1]);
  await query("commit");
  const clients = [
    new pg.Client({ connectionString: url }),
    new pg.Client({ connectionString: url }),
  ];
  await Promise.all(clients.map((c) => c.connect()));
  try {
    await Promise.all(
      clients.map((c) =>
        c.query("set lock_timeout='10s'; set statement_timeout='20s'"),
      ),
    );
    await check(
      "concurrent purchases cannot oversell or deadlock",
      async () => {
        const body = request({
          items: [{ variantId: v1, quantity: 4 }],
          expectedTotal: 28600,
        });
        const result = await Promise.allSettled(
          clients.map((c, i) =>
            create(
              { ...body, idempotencyKey: randomUUID() },
              null,
              hash(`race-${i}`),
              proof,
              true,
              c,
            ),
          ),
        );
        assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
        const rejected = result.find((r) => r.status === "rejected");
        assert.match(rejected.reason.message, /INSUFFICIENT_STOCK/);
        assert.equal(
          (
            await query(
              "select stock from public.product_variants where id=$1",
              [v1],
            )
          ).rows[0].stock,
          2,
        );
      },
    );
    await check(
      "concurrent same-key retries deduct inventory exactly once",
      async () => {
        await query("update public.product_variants set stock=6 where id=$1", [
          v1,
        ]);
        const body = request();
        const result = await Promise.all(
          clients.map((c) => create(body, null, scope, proof, true, c)),
        );
        assert.equal(result[0].id, result[1].id);
        assert.equal(
          (
            await query(
              "select stock from public.product_variants where id=$1",
              [v1],
            )
          ).rows[0].stock,
          4,
        );
      },
    );
    await check(
      "concurrent hierarchy edits cannot create cycles (read committed and repeatable read)",
      async () => {
        await query("update public.products set status='draft' where id=$1", [
          product,
        ]);
        for (const level of ["read committed", "repeatable read"]) {
          await query(
            "update public.categories set parent_id=null where id=any($1::uuid[])",
            [[cat, child]],
          );
          await Promise.all(
            clients.map((c) => c.query(`begin isolation level ${level}`)),
          );
          await Promise.all(
            clients.map((c) =>
              c.query("select count(*) from public.categories"),
            ),
          );
          const jobs = clients.map(async (c, i) => {
            try {
              await c.query(
                "update public.categories set parent_id=$1 where id=$2",
                i ? [cat, child] : [child, cat],
              );
              await c.query("commit");
              return true;
            } catch (e) {
              await c.query("rollback");
              assert.match(e.message, /CATEGORY_CYCLE|could not serialize/);
              return false;
            }
          });
          const result = await Promise.all(jobs);
          assert.equal(result.filter(Boolean).length, 1);
        }
      },
    );
  } finally {
    await Promise.all(clients.map((c) => c.end()));
  }
  // Clean up ONLY explicit integration-test IDs created above, preserving all original and seeded records.
  await query("begin");
  await query("select private.acquire_catalog_lock()");
  await query(
    "delete from private.checkout_requests where order_id in(select order_id from public.order_items where product_id=$1)",
    [product],
  );
  await query(
    "delete from public.order_item_packing_checks where order_item_id in (select id from public.order_items where product_id=$1)",
    [product],
  );
  for (const table of [
    "order_email_outbox",
    "order_shipments",
    "order_notes",
    "order_payment_confirmations",
    "order_activity_logs",
  ]) {
    await query(
      `delete from public.${table} where order_id in(select order_id from public.order_items where product_id=$1)`,
      [product],
    );
  }
  await query(
    "delete from public.orders where id in(select order_id from public.order_items where product_id=$1)",
    [product],
  );
  await query("delete from public.products where id=$1", [product]);
  await query("delete from public.categories where id=any($1::uuid[])", [
    [cat, child],
  ]);
  await query("delete from public.shipping_methods where id=$1", [shipping]);
  await query("commit");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    host.port === "56332"
      ? Number(
          (await query("show server_version_num")).rows[0].server_version_num,
        ) >= 170000
        ? "artifacts/database/integration-pg17.json"
        : "artifacts/database/integration-pg15.json"
      : "artifacts/database/integration.json",
    JSON.stringify(
      {
        postgres: (await query("show server_version")).rows[0].server_version,
        checks,
        passed: checks.length,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Passed ${checks.length} database integration checks`);
} catch (error) {
  await query("rollback").catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.end();
}
