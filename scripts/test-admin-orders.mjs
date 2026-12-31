import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
import { runVietQrChecks } from "./database/test-vietqr.mjs";
import { runVoucherChecks } from "./database/test-vouchers.mjs";
import { runP1Checks } from "./database/test-order-operations.mjs";
const url =
  process.env.MACHMO_TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:56322/postgres";
const address = new URL(url);
if (
  !["127.0.0.1", "localhost"].includes(address.hostname) ||
  !["56322", "56332"].includes(address.port)
)
  throw Error(
    "OMS tests require the isolated local database; hosted fixtures are forbidden",
  );
const db = new pg.Client({ connectionString: url });
await db.connect();
const ids = Object.fromEntries(
  [
    "admin",
    "manager",
    "reader",
    "customer",
    "other",
    "inventory",
    "category",
    "product",
    "variant",
    "shipping",
    "role",
  ].map((k) => [k, randomUUID()]),
);
const marker = `oms-${ids.product}`;
const scope = createHash("sha256").update(marker).digest("hex");
const checks = [];
const query = (sql, args = []) => db.query(sql, args);
async function actor(name, fn, client = db) {
  await client.query(
    `set local role ${name === "anon" ? "anon" : name === "service" ? "service_role" : "authenticated"}`,
  );
  await client.query("select set_config('request.jwt.claim.sub',$1,true)", [
    ids[name] ?? "",
  ]);
  try {
    return await fn(client);
  } finally {
    await client.query("reset role").catch(() => {});
  }
}
async function denied(
  fn,
  pattern = /FORBIDDEN|permission denied/,
  client = db,
) {
  await client.query("savepoint expected_error");
  let failure;
  try {
    await fn();
  } catch (e) {
    failure = e;
  }
  await client.query("rollback to savepoint expected_error");
  assert.ok(failure, "Expected operation to fail");
  assert.match(failure.message, pattern);
}
async function check(name, fn) {
  await query("begin");
  await query("set local statement_timeout='10s'");
  try {
    await fn();
    await query("set constraints all immediate");
    checks.push(name);
    console.log(`PASS ${name}`);
  } finally {
    await query("rollback");
  }
}
async function order(method = "cod", user = null, client = db) {
  const request = {
    idempotencyKey: randomUUID(),
    items: [{ variantId: ids.variant, quantity: 2 }],
    name: marker,
    phone: "0901234567",
    email: "oms-fixture@example.invalid",
    address: "Địa chỉ kiểm thử",
    city: "test",
    ward: "Phường kiểm thử",
    note: "Ghi chú khách hàng",
    shippingMethodId: ids.shipping,
    paymentMethod: method,
    expectedTotal: 27000,
  };
  // Model historical orders for the fulfillment regression checks.
  // Current VietQR checkout is exercised by runVietQrChecks.
  const result = (await client.query(
    "select private.create_order_before_vietqr($1::jsonb,$2,$3,$3,true) result",
    [JSON.stringify(request), user, scope],
  )).rows[0].result;
  return result;
}
const mutate = (o, action, payload = {}, client = db) =>
  client.query("select public.admin_mutate_order($1,$2,$3,$4::jsonb) result", [
    o.id,
    o.version ?? 0,
    action,
    JSON.stringify(payload),
  ]);
const state = async (o) =>
  (
    await query(
      "select id,status,payment_status,version,inventory_status,delivered_at from public.orders where id=$1",
      [o.id],
    )
  ).rows[0];
const list = async (filters = {}, search = "") =>
  (
    await query("select public.admin_order_list($1::jsonb,$2) result", [
      JSON.stringify({ page: 1, pageSize: 20, ...filters }),
      search,
    ])
  ).rows[0].result;
const detail = async (o) =>
  (await query("select public.admin_order_detail($1) result", [o.id])).rows[0]
    .result;
const stock = async () =>
  (
    await query("select stock from public.product_variants where id=$1", [
      ids.variant,
    ])
  ).rows[0].stock;
const payment = { amount: 27000, reference: "TX-VALID-001", verified: true };
async function advance(o, actions = ["confirm", "pack", "ship", "complete"]) {
  for (const action of actions) {
    if (action === "ship") {
      const i = (
        await query(
          "select id,quantity from public.order_items where order_id=$1",
          [o.id],
        )
      ).rows[0];
      for (const [operation, payload] of [
        ["check", { itemId: i.id, checkVersion: 0, quantity: i.quantity }],
        ["packed", {}],
      ]) {
        const v = (await state(o)).version;
        await actor("admin", () =>
          query("select public.admin_order_operations($1,$2,$3,$4::jsonb)", [
            o.id,
            v,
            operation,
            JSON.stringify(payload),
          ]),
        );
      }
    }
    const current = await state(o);
    await actor("admin", () =>
      mutate(
        current,
        action,
        action === "ship"
          ? { kind: "local", carrier: "Giao nội bộ kiểm thử" }
          : {},
      ),
    );
  }
  return state(o);
}
async function setup() {
  await query("begin");
  for (const name of [
    "admin",
    "manager",
    "reader",
    "customer",
    "other",
    "inventory",
  ]) {
    await query("insert into auth.users(id,email) values($1,$2)", [
      ids[name],
      `${marker}-${name}@example.invalid`,
    ]);
    await query("insert into public.profiles(id,full_name) values($1,$2)", [
      ids[name],
      `Nhân viên kiểm thử ${name}`,
    ]);
  }
  for (const [user, role] of [
    ["admin", "admin"],
    ["manager", "order_manager"],
    ["inventory", "inventory_manager"],
  ])
    await query(
      "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name=$2",
      [ids[user], role],
    );
  await query("insert into public.roles(id,name) values($1,$2)", [
    ids.role,
    `oms_reader_${ids.role.replaceAll("-", "")}`,
  ]);
  await query(
    "insert into public.role_permissions(role_id,permission_id) select $1,id from public.permissions where name in ('admin.access','orders.read')",
    [ids.role],
  );
  await query("insert into public.user_roles(user_id,role_id) values($1,$2)", [
    ids.reader,
    ids.role,
  ]);
  await query(
    "insert into public.categories(id,slug,name,is_active) values($1,$2,$2,true)",
    [ids.category, marker],
  );
  await query(
    "insert into public.products(id,slug,name,category_id,status,is_genuine,data_verified) values($1,$2,$2,$3,'active',null,true)",
    [ids.product, marker, ids.category],
  );
  await query(
    "insert into public.product_variants(id,product_id,name,price,stock,is_default) values($1,$2,'Mặc định',1000,10000,true)",
    [ids.variant, ids.product],
  );
  await query(
    "insert into public.shipping_methods(id,code,name,fee,is_active,is_test,regions) values($1,$2,'Vận chuyển kiểm thử',25000,true,true,array['test'])",
    [ids.shipping, marker],
  );
  await query("commit");
}
try {
  await setup();
  await check("staff pickup sale shows variant stock and records one paid guest order", async () => {
    const unavailable = randomUUID();
    await query(
      "insert into public.product_variants(id,product_id,name,price,stock) values($1,$2,'Hết hàng',1000,0)",
      [unavailable, ids.product],
    );
    const request = {
      idempotencyKey: randomUUID(),
      name: marker,
      phone: "0901234567",
      expectedTotal: 2000,
      items: [{ variantId: ids.variant, quantity: 2 }],
    };
    const catalog = async () =>
      (await query("select public.admin_store_order_catalog($1) result", [marker])).rows[0].result;
    const create = async (input = request) =>
      (await query("select public.admin_create_store_order($1) id", [input])).rows[0].id;
    for (const who of ["anon", "customer", "reader", "inventory", "service"]) {
      await actor(who, async () => {
        await denied(catalog);
        await denied(create);
      });
    }
    const initial = await stock();
    const id = await actor("manager", async () => {
      const [product] = await catalog();
      assert.equal(product.id, ids.product);
      assert.deepEqual(product.variants.map((v) => [v.id, v.stock]), [
        [ids.variant, initial],
        [unavailable, 0],
      ]);
      await denied(() => create({ ...request, phone: "" }), /INVALID_RECIPIENT/);
      await denied(() => create({ ...request, expectedTotal: 1000 }), /PRICE_CHANGED/);
      await denied(() => create({
        ...request,
        items: [...request.items, { variantId: unavailable, quantity: 1 }],
      }), /INSUFFICIENT_STOCK/);
      const id = await create();
      assert.equal(await create(), id);
      await denied(() => create({ ...request, name: "Khách khác" }), /IDEMPOTENCY_PAYLOAD_CHANGED/);
      const sale = await detail({ id });
      assert.equal(sale.is_guest, true);
      assert.equal(sale.status, "delivered");
      assert.ok(sale.delivered_at);
      assert.equal(sale.payment_status, "paid");
      assert.equal(sale.payment_method, "store");
      assert.equal(sale.shipping_name, "Nhận hàng tại cửa hàng");
      assert.equal(sale.shipping_fee, 0);
      assert.equal(sale.total, 2000);
      const { rows: [operations] } = await query("select public.admin_order_p1($1) data", [id]);
      assert.equal(operations.data.shipment.delivery_kind, "pickup");
      return id;
    });
    assert.equal(await stock(), initial - 2);
    const { rows: [receipt] } = await query(
      "select amount::int, confirmed_by from public.order_payment_confirmations where order_id=$1",
      [id],
    );
    assert.deepEqual(receipt, { amount: 2000, confirmed_by: ids.manager });
  });
  await check(
    "anonymous, customers, inventory staff and service role cannot invoke admin reads",
    async () => {
      for (const who of ["anon", "customer", "inventory", "service"])
        await actor(who, () => denied(() => list()));
    },
  );
  await check(
    "reader can read orders but receives neither notes nor activity; no privileged table grants",
    async () => {
      const o = await order();
      await actor("admin", () =>
        mutate(o, "note", { content: "Nội bộ bí mật" }),
      );
      await actor("reader", async () => {
        const d = await detail(o);
        assert.equal(d.customer_name, marker);
        assert.equal(d.notes, null);
        assert.equal(d.activity, null);
        await denied(() => mutate({ ...o, version: 1 }, "payment", payment));
        await denied(() =>
          mutate({ ...o, version: 1 }, "cancel", { reason: "Không được phép" }),
        );
        await denied(() =>
          query("select public.admin_order_history($1,'notes')", [o.id]),
        );
        await denied(() =>
          query("select public.admin_order_history($1,'activity')", [o.id]),
        );
      });
      for (const table of [
        "order_notes",
        "order_activity_logs",
        "order_payment_confirmations",
      ])
        for (const who of ["anon", "authenticated", "service_role"])
          for (const privilege of [
            "SELECT",
            "INSERT",
            "UPDATE",
            "DELETE",
            "TRUNCATE",
          ])
            assert.equal(
              (
                await query("select has_table_privilege($1,$2,$3) allowed", [
                  who,
                  `public.${table}`,
                  privilege,
                ])
              ).rows[0].allowed,
              false,
            );
    },
  );
  await check(
    "warehouse role has fulfillment and notes but no financial or cancellation capability",
    async () => {
      const o = await order();
      await actor("manager", async () => {
        await mutate(o, "confirm");
        await denied(() => mutate({ ...o, version: 1 }, "payment", payment));
        await denied(() =>
          mutate({ ...o, version: 1 }, "cancel", { reason: "Không được phép" }),
        );
      });
    },
  );
  await check(
    "customer ownership, protected snapshots and REST-equivalent write privileges remain fenced",
    async () => {
      const own = await order("cod", ids.customer),
        other = await order("cod", ids.other);
      await actor("customer", async () => {
        assert.equal(
          (await query("select id from public.orders where id=$1", [own.id]))
            .rowCount,
          1,
        );
        assert.equal(
          (await query("select id from public.orders where id=$1", [other.id]))
            .rowCount,
          0,
        );
        await denied(() =>
          query("update public.orders set payment_status='paid' where id=$1", [
            own.id,
          ]),
        );
        await denied(() =>
          query(
            "insert into public.order_notes(order_id,author_name_snapshot,content) values($1,'Giả mạo','Giả mạo')",
            [own.id],
          ),
        );
        await denied(() => query("select * from public.order_activity_logs"));
        await denied(() => query("select * from public.order_notes"));
        await denied(() =>
          query("select public.get_order($1,$2,null,null)", [
            other.code,
            ids.other,
          ]),
        );
        await denied(() =>
          query("select private.cancel_order_core($1,$2,true,$3)", [
            own.id,
            ids.admin,
            "Giả mạo",
          ]),
        );
      });
    },
  );
  await check(
    "revoking role assignments and individual permissions takes effect without token refresh",
    async () => {
      const o = await order();
      await query("delete from public.user_roles where user_id=$1", [
        ids.admin,
      ]);
      await actor("admin", () => denied(() => list()));
      await query(
        "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'",
        [ids.admin],
      );
      await query(
        "delete from public.role_permissions where role_id=(select id from public.roles where name='admin') and permission_id=(select id from public.permissions where name='orders.payment.manage')",
      );
      await actor("admin", () => denied(() => mutate(o, "payment", payment)));
    },
  );
  await check(
    "COD fulfillment follows all four transitions without additional stock deduction or automatic payment",
    async () => {
      const o = await order();
      const before = await stock();
      const current = await advance(o);
      assert.equal(current.status, "delivered");
      assert.equal(current.version, "6");
      assert.equal(current.payment_status, "pending");
      assert.ok(current.delivered_at);
      assert.equal(await stock(), before);
      const d = await actor("admin", () => detail(o));
      for (const field of [
        "confirmed_at",
        "packing_at",
        "shipped_at",
        "delivered_at",
      ])
        assert.ok(d[field]);
      assert.equal(d.activity.total, 7);
    },
  );
  await check(
    "invalid skipped, backward and terminal fulfillment transitions are rejected",
    async () => {
      const o = await order();
      await actor("admin", () =>
        denied(() => mutate(o, "ship"), /PACKING_INCOMPLETE/),
      );
      await advance(o, ["confirm"]);
      await actor("admin", () =>
        denied(
          () => mutate({ ...o, version: 1 }, "confirm"),
          /INVALID_TRANSITION/,
        ),
      );
      await advance(o, ["pack", "ship", "complete"]);
      await actor("admin", () =>
        denied(
          () => mutate({ ...o, version: 6 }, "pack"),
          /INVALID_TRANSITION/,
        ),
      );
      await actor("admin", () =>
        denied(
          () => mutate({ ...o, version: 6 }, "cancel", { reason: "Đã giao" }),
          /ORDER_NOT_CANCELLABLE/,
        ),
      );
    },
  );
  await check(
    "prepaid fulfillment requires verified payment while COD may remain pending",
    async () => {
      const o = await order("bank_transfer");
      await actor("admin", async () => {
        await denied(() => mutate(o, "confirm"), /BANK_PAYMENT_REQUIRED/);
        await mutate(o, "payment", payment);
        await mutate({ ...o, version: 1 }, "confirm");
      });
      assert.equal((await state(o)).status, "confirmed");
      assert.equal((await state(o)).payment_status, "paid");
    },
  );
  await check(
    "legacy inventory and unsupported store payment methods cannot enter ordinary fulfillment",
    async () => {
      const o = await order();
      await query(
        "update public.orders set inventory_status='legacy' where id=$1",
        [o.id],
      );
      await actor("admin", () =>
        denied(() => mutate(o, "confirm"), /LEGACY_INVENTORY/),
      );
      await query(
        "update public.orders set inventory_status='deducted',payment_method='store' where id=$1",
        [o.id],
      );
      await actor("admin", () =>
        denied(() => mutate(o, "confirm"), /UNSUPPORTED_PAYMENT_METHOD/),
      );
    },
  );
  await check(
    "bank confirmation atomically records authoritative amount, verified actor, timestamp and event",
    async () => {
      const o = await order("bank_transfer");
      await actor("admin", () =>
        mutate(o, "payment", {
          ...payment,
          note: "Đối chiếu nội bộ",
          actorId: ids.other,
          expectedAmount: 1,
        }),
      );
      const row = (
        await query(
          "select * from public.order_payment_confirmations where order_id=$1",
          [o.id],
        )
      ).rows[0];
      assert.equal(row.confirmed_by, ids.admin);
      assert.equal(row.amount, "27000");
      assert.equal(row.receiving_account_scope, "store_bank_transfer");
      assert.ok(row.confirmed_at);
      const d = await actor("admin", () => detail(o));
      assert.equal(d.total, 27000);
      assert.equal(d.payment_status, "paid");
      assert.equal(d.activity.rows[0].event_type, "payment_confirmed");
      assert.equal(
        (await actor("reader", () => detail(o))).payment.verification_note,
        null,
      );
    },
  );
  await check(
    "underpayment, overpayment, fractional amounts, absent verification and missing reference are rejected",
    async () => {
      const o = await order("bank_transfer");
      await actor("admin", async () => {
        for (const amount of [0, 26999, 27001, 27000.5, "27000"])
          await denied(
            () => mutate(o, "payment", { ...payment, amount }),
            /PAYMENT_AMOUNT_MISMATCH/,
          );
        for (const reference of ["", null, "  ", "TX with @"])
          await denied(
            () => mutate(o, "payment", { ...payment, reference }),
            /PAYMENT_REFERENCE_REQUIRED/,
          );
        await denied(
          () => mutate(o, "payment", { ...payment, verified: false }),
          /PAYMENT_VERIFICATION_REQUIRED/,
        );
      });
      assert.equal((await state(o)).payment_status, "pending");
      assert.equal(
        (
          await query(
            "select id from public.order_payment_confirmations where order_id=$1",
            [o.id],
          )
        ).rowCount,
        0,
      );
    },
  );
  await check(
    "duplicate canonical transaction references and duplicate confirmation cannot produce a second payment",
    async () => {
      const a = await order("bank_transfer"),
        b = await order("bank_transfer");
      await actor("admin", async () => {
        await mutate(a, "payment", payment);
        await denied(
          () =>
            mutate(b, "payment", { ...payment, reference: " tx-valid-001 " }),
          /duplicate key/,
        );
        await denied(
          () => mutate({ ...a, version: 1 }, "payment", payment),
          /PAYMENT_ALREADY_CONFIRMED/,
        );
      });
      assert.equal((await state(b)).payment_status, "pending");
    },
  );
  await check(
    "COD confirmation is rejected before delivery and explicitly recorded after delivery",
    async () => {
      const o = await order();
      await actor("admin", () =>
        denied(
          () => mutate(o, "payment", { amount: 27000, verified: true }),
          /COD_REQUIRES_DELIVERY/,
        ),
      );
      await advance(o);
      await actor("admin", () =>
        mutate({ ...o, version: 6 }, "payment", {
          amount: 27000,
          verified: true,
        }),
      );
      assert.equal((await state(o)).payment_status, "paid");
      const p = (
        await query(
          "select transaction_reference,receiving_account_scope from public.order_payment_confirmations where order_id=$1",
          [o.id],
        )
      ).rows[0];
      assert.deepEqual(p, {
        transaction_reference: null,
        receiving_account_scope: null,
      });
    },
  );
  for (const [stage, actions] of [
    ["new", []],
    ["confirmed", ["confirm"]],
    ["packing", ["confirm", "pack"]],
  ])
    await check(
      `staff cancellation from ${stage} restores stock once and records reason/actor`,
      async () => {
        const o = await order();
        await advance(o, actions);
        const before = await stock();
        const current = await state(o);
        await actor("admin", () =>
          mutate(current, "cancel", { reason: "Khách yêu cầu hủy" }),
        );
        assert.equal(await stock(), before + 2);
        await actor("admin", () =>
          denied(
            () => mutate(current, "cancel", { reason: "Lặp lại" }),
            /ORDER_CONFLICT/,
          ),
        );
        assert.equal(await stock(), before + 2);
        const d = await actor("admin", () => detail(o));
        assert.equal(d.cancellation_reason, "Khách yêu cầu hủy");
        assert.ok(d.cancelled_at);
        assert.equal(
          d.activity.rows[0].actor_name_snapshot,
          "Nhân viên kiểm thử admin",
        );
      },
    );
  await check(
    "shared customer cancellation preserves ownership and restores inventory exactly once",
    async () => {
      const o = await order("cod", ids.customer);
      const before = await stock();
      for (let i = 0; i < 2; i++)
        await query("select public.cancel_order($1,$2,null,null)", [
          o.code,
          ids.customer,
        ]);
      assert.equal(await stock(), before + 2);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_activity_logs where order_id=$1 and event_type='cancelled'",
            [o.id],
          )
        ).rows[0].n,
        1,
      );
    },
  );
  await check(
    "customer cancellation remains unavailable after packing; staff cancellation requires a reason",
    async () => {
      const o = await order("cod", ids.customer);
      await actor("admin", () =>
        denied(
          () => mutate(o, "cancel", { reason: " " }),
          /CANCELLATION_REASON_REQUIRED/,
        ),
      );
      await advance(o, ["confirm", "pack"]);
      await denied(
        () =>
          query("select public.cancel_order($1,$2,null,null)", [
            o.code,
            ids.customer,
          ]),
        /ORDER_NOT_CANCELLABLE/,
      );
    },
  );
  await check(
    "paid and cancelled orders cannot be cancelled or paid again",
    async () => {
      const paid = await order("bank_transfer");
      await actor("admin", () => mutate(paid, "payment", payment));
      const before = await stock();
      await actor("admin", () =>
        denied(
          () =>
            mutate({ ...paid, version: 1 }, "cancel", {
              reason: "Không hoàn tiền",
            }),
          /ORDER_NOT_CANCELLABLE/,
        ),
      );
      assert.equal(await stock(), before);
      const cancelled = await order("bank_transfer");
      await actor("admin", () =>
        mutate(cancelled, "cancel", { reason: "Hủy trước thanh toán" }),
      );
      await actor("admin", () =>
        denied(
          () => mutate({ ...cancelled, version: 1 }, "payment", payment),
          /ORDER_NOT_PAYABLE/,
        ),
      );
    },
  );
  await check(
    "failure after inventory restoration rolls back stock, status and audit atomically",
    async () => {
      const o = await order();
      const before = await stock();
      await query(
        `create function private.oms_test_fail_event() returns trigger language plpgsql as $$begin if new.event_type='cancelled' then raise exception 'TEST_EVENT_FAILURE'; end if;return new;end$$;create trigger oms_test_fail before insert on public.order_activity_logs for each row execute function private.oms_test_fail_event()`,
      );
      await actor("admin", () =>
        denied(
          () => mutate(o, "cancel", { reason: "Rollback" }),
          /TEST_EVENT_FAILURE/,
        ),
      );
      assert.equal(await stock(), before);
      assert.equal((await state(o)).status, "new");
    },
  );
  await check(
    "deleted variants block stock restoration and historical order details stay readable",
    async () => {
      const o = await order();
      await query(
        "update public.order_items set variant_id=null,product_id=null where order_id=$1",
        [o.id],
      );
      const before = await stock();
      await actor("admin", () =>
        denied(
          () => mutate(o, "cancel", { reason: "Không còn biến thể" }),
          /MISSING_VARIANT/,
        ),
      );
      assert.equal(await stock(), before);
      const d = await actor("admin", () => detail(o));
      assert.equal(d.items[0].sku_snapshot, null);
      assert.equal(d.items[0].price, 1000);
      assert.equal(d.items[0].product_name, marker);
    },
  );
  await check(
    "current catalog price, hidden products and contact profile edits cannot rewrite historical snapshots",
    async () => {
      const o = await order("cod", ids.customer);
      await query("update public.product_variants set price=9000 where id=$1", [
        ids.variant,
      ]);
      await query("update public.products set status='hidden' where id=$1", [
        ids.product,
      ]);
      await query(
        "update public.profiles set full_name='Tên mới',phone='0999999999' where id=$1",
        [ids.customer],
      );
      const d = await actor("admin", () => detail(o));
      assert.equal(d.items[0].price, 1000);
      assert.equal(d.total, 27000);
      assert.equal(d.customer_name, marker);
      assert.equal(d.phone, "0901234567");
    },
  );
  await check(
    "notes are append-only plain text with verified actor and are absent from customer DTOs",
    async () => {
      const o = await order("cod", ids.customer);
      await actor("admin", async () => {
        await denied(() => mutate(o, "note", { content: " " }), /INVALID_NOTE/);
        await denied(
          () => mutate(o, "note", { content: "x".repeat(2001) }),
          /INVALID_NOTE/,
        );
        await mutate(o, "note", {
          content: "<script>alert(1)</script>",
          authorId: ids.other,
        });
      });
      const d = await actor("admin", () => detail(o));
      assert.equal(d.notes.rows[0].content, "<script>alert(1)</script>");
      assert.equal(
        d.notes.rows[0].author_name_snapshot,
        "Nhân viên kiểm thử admin",
      );
      const customer = (
        await query("select public.get_order($1,$2,null,null) result", [
          o.code,
          ids.customer,
        ])
      ).rows[0].result;
      for (const key of [
        "notes",
        "activity",
        "payment",
        "cancelled_by",
        "actor_id",
      ])
        assert.ok(!(key in customer));
      await actor("admin", async () => {
        await denied(() =>
          query(
            "update public.order_notes set content='changed' where order_id=$1",
            [o.id],
          ),
        );
        await denied(() =>
          query("delete from public.order_activity_logs where order_id=$1", [
            o.id,
          ]),
        );
      });
    },
  );
  await check(
    "history endpoints paginate deterministically without exposing notes to unprivileged staff",
    async () => {
      const o = await order();
      await query(
        "insert into public.order_notes(order_id,author_id,author_name_snapshot,content) select $1,$2,'Nhân viên kiểm thử',n::text from generate_series(1,55) n",
        [o.id, ids.admin],
      );
      await actor("admin", async () => {
        const d = await detail(o);
        assert.equal(d.notes.total, 55);
        assert.equal(d.notes.rows.length, 50);
        const h = (
          await query(
            "select public.admin_order_history($1,'notes',50) result",
            [o.id],
          )
        ).rows[0].result;
        assert.equal(h.rows.length, 5);
        assert.equal(
          new Set([...d.notes.rows, ...h.rows].map((n) => n.id)).size,
          55,
        );
      });
    },
  );
  await check(
    "list search is literal, supports reference/name/phone/email and filters server-side",
    async () => {
      const o = await order();
      await actor("admin", async () => {
        for (const search of [
          o.code,
          marker,
          "0901234567",
          "oms-fixture@example.invalid",
        ])
          assert.ok(
            (await list({}, search)).orders.some((row) => row.id === o.id),
          );
        for (const search of ["%') OR true --", "lookup_code.ilike.%", "_"])
          assert.equal((await list({}, search)).total, 0);
        assert.equal((await list({ status: "new" }, marker)).total, 1);
        assert.equal((await list({ paymentStatus: "paid" }, marker)).total, 0);
        assert.equal(
          (await list({ paymentMethod: "bank_transfer" }, marker)).total,
          0,
        );
        const row = (await list({ shippingMethod: ids.shipping }, marker))
          .orders[0];
        assert.equal(row.item_count, 1);
        assert.equal(row.quantity, 2);
        assert.ok(!("email" in row));
        assert.ok(!("address" in row));
      });
    },
  );
  await check(
    "all sort modes use persisted dates and amounts with deterministic ties",
    async () => {
      const a = await order(),
        b = await order();
      await query(
        "update public.orders set created_at=now()-interval '2 days',subtotal=2000,total=27000 where id=$1",
        [a.id],
      );
      await query(
        "update public.orders set created_at=now()-interval '1 day',subtotal=3000,total=28000 where id=$1",
        [b.id],
      );
      await actor("admin", async () => {
        for (const [sort, expected] of [
          ["newest", b.id],
          ["oldest", a.id],
          ["total_desc", b.id],
          ["total_asc", a.id],
        ])
          assert.equal((await list({ sort }, marker)).orders[0].id, expected);
        assert.equal(
          (await list({ from: new Date().toISOString().slice(0, 10) }, marker))
            .total,
          0,
        );
      });
    },
  );
  await check(
    "tab counts ignore selected status but honor other filters and never depend on current page",
    async () => {
      const a = await order(),
        b = await order();
      await advance(b, ["confirm"]);
      await actor("admin", async () => {
        const result = await list({ status: "new" }, marker);
        assert.equal(result.total, 1);
        assert.equal(result.counts.new, 1);
        assert.equal(result.counts.confirmed, 1);
        assert.equal(result.orders[0].id, a.id);
      });
    },
  );
  await check(
    "pagination, page size and deterministic sorting never fetch the whole order table",
    async () => {
      for (let i = 0; i < 23; i++) await order();
      await actor("admin", async () => {
        const a = await list({}, marker),
          b = await list({ page: 2 }, marker);
        assert.equal(a.total, 23);
        assert.equal(a.orders.length, 20);
        assert.equal(b.orders.length, 3);
        assert.equal(
          new Set([...a.orders, ...b.orders].map((o) => o.id)).size,
          23,
        );
        const oldest = await list({ sort: "oldest", pageSize: 50 }, marker);
        assert.equal(oldest.orders.length, 23);
        assert.equal(oldest.orders[0].id, a.orders[0].id); // Equal checkout timestamps use the deterministic id key.
        await denied(
          () => list({ sort: "created_at;drop table orders" }, marker),
          /INVALID_FILTER/,
        );
        await denied(() => list({ pageSize: 999 }, marker), /INVALID_FILTER/);
      });
    },
  );
  await check(
    "Vietnam business day uses half-open boundaries and delivered statistics use delivery time",
    async () => {
      const a = await order(),
        b = await order(),
        c = await order();
      const boundary = (
        await query(
          "select date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh' first",
        )
      ).rows[0].first;
      await query(
        "update public.orders set created_at=$2::timestamptz-interval '1 second' where id=$1",
        [a.id, boundary],
      );
      await query("update public.orders set created_at=$2 where id=$1", [
        b.id,
        boundary,
      ]);
      await query(
        "update public.orders set created_at=$2::timestamptz+interval '1 day' where id=$1",
        [c.id, boundary],
      );
      await query(
        "update public.orders set status='delivered',delivered_at=now() where id=$1",
        [a.id],
      );
      await actor("admin", async () => {
        const today = await list({ metric: "created_today" }, marker),
          delivered = await list({ metric: "delivered_today" }, marker);
        assert.equal(today.total, 1);
        assert.equal(today.orders[0].id, b.id);
        assert.equal(delivered.total, 1);
        assert.equal(delivered.orders[0].id, a.id);
        assert.ok(delivered.stats.delivered_today >= 1);
      });
    },
  );
  await check(
    "historical delivered orders keep missing milestones null and are counted as unavailable history",
    async () => {
      const o = await order();
      await query("update public.orders set status='delivered' where id=$1", [
        o.id,
      ]);
      await actor("admin", async () => {
        const d = await detail(o);
        assert.equal(d.delivered_at, null);
        assert.equal(d.confirmed_at, null);
        assert.ok((await list()).stats.delivered_unknown > 0);
        assert.equal(
          (await list({ metric: "delivered_today" }, marker)).total,
          0,
        );
      });
    },
  );
  // Commit only explicitly identified local fixtures to test real connections/locks.
  for (const scenario of [
    "two confirmations",
    "payment versus cancellation",
    "cancellation versus packing",
    "two cancellations",
    "customer cancellation versus confirmation",
    "duplicate bank reference",
  ]) {
    const a = await order(
      scenario.includes("payment") || scenario.includes("reference")
        ? "bank_transfer"
        : "cod",
    );
    const b =
      scenario === "duplicate bank reference"
        ? await order("bank_transfer")
        : a;
    if (scenario === "cancellation versus packing")
      await query("update public.orders set status='confirmed' where id=$1", [
        a.id,
      ]);
    const before = await stock();
    const clients = [
      new pg.Client({ connectionString: url }),
      new pg.Client({ connectionString: url }),
    ];
    await Promise.all(clients.map((c) => c.connect()));
    try {
      const jobs = clients.map(async (client, index) => {
        await client.query("begin");
        await client.query("set local statement_timeout='10s'");
        try {
          await actor(
            "admin",
            async () => {
              if (
                scenario === "customer cancellation versus confirmation" &&
                index === 0
              ) {
                await client.query("reset role");
                await client.query("set local role service_role");
                await client.query(
                  "select public.cancel_order($1,null,$2,null)",
                  [a.code, scope],
                );
                return;
              }
              const action =
                scenario === "two confirmations"
                  ? "confirm"
                  : scenario === "payment versus cancellation"
                    ? index
                      ? "cancel"
                      : "payment"
                    : scenario === "cancellation versus packing"
                      ? index
                        ? "pack"
                        : "cancel"
                      : scenario === "two cancellations"
                        ? "cancel"
                        : scenario ===
                            "customer cancellation versus confirmation"
                          ? "confirm"
                          : "payment";
              await mutate(
                index ? b : a,
                action,
                action === "payment"
                  ? {
                      ...payment,
                      reference: `RACE-${scenario.replaceAll(" ", "-")}-${ids.product}`,
                    }
                  : { reason: "Kiểm thử đồng thời" },
                client,
              );
            },
            client,
          );
          await client.query("commit");
          return { ok: true };
        } catch (e) {
          await client.query("rollback");
          return { ok: false, error: e.message };
        }
      });
      const results = await Promise.all(jobs);
      if (scenario === "customer cancellation versus confirmation")
        assert.ok(
          results.some((r) => r.ok),
          JSON.stringify(results),
        );
      else
        assert.equal(
          results.filter((r) => r.ok).length,
          1,
          JSON.stringify(results),
        );
      const final = await state(a);
      const cancelled = final.status === "cancelled";
      assert.equal(await stock(), before + (cancelled ? 2 : 0));
      if (scenario === "payment versus cancellation") {
        assert.ok(
          (cancelled && final.payment_status === "pending") ||
            (!cancelled && final.payment_status === "paid"),
        );
      }
      if (scenario === "duplicate bank reference")
        assert.equal(
          (
            await query(
              "select count(*)::int n from public.order_payment_confirmations where order_id=any($1::uuid[])",
              [[a.id, b.id]],
            )
          ).rows[0].n,
          1,
        );
      checks.push(`concurrency: ${scenario}`);
      console.log(`PASS concurrency: ${scenario}`);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  }
  await runVietQrChecks({db, url, ids, query, actor, denied, check, state, stock, mutate, detail, list});
  await runP1Checks({
    db,
    url,
    ids,
    query,
    order,
    actor,
    denied,
    check,
    state,
    stock,
    mutate,
    advance,
  });
  await runVoucherChecks({ url, ids, query, actor, denied, check, state, stock, detail, marker });
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    process.env.MACHMO_OMS_TEST_REPORT ?? "artifacts/database/admin-orders.json",
    JSON.stringify(
      {
        postgres: (await query("show server_version")).rows[0].server_version,
        passed: checks.length,
        checks,
        localOnly: true,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Passed ${checks.length} OMS database checks.`);
} finally {
  await query("rollback").catch(() => {});
  await query("begin");
  await query(
    "delete from public.order_item_packing_checks where order_item_id in (select id from public.order_items where product_id=$1)",
    [ids.product],
  );
  for (const table of [
    "order_email_outbox",
    "order_shipments",
    "order_notes",
    "order_payment_confirmations",
    "order_activity_logs",
  ])
    await query(
      `delete from public.${table} where order_id in(select order_id from public.order_items where product_id=$1)`,
      [ids.product],
    );
  await query(
    "delete from private.checkout_requests where order_id in(select order_id from public.order_items where product_id=$1)",
    [ids.product],
  );
  await query(
    "delete from public.orders where id in(select order_id from public.order_items where product_id=$1)",
    [ids.product],
  );
  await query("delete from public.products where id=$1", [ids.product]);
  await query("delete from public.categories where id=$1", [ids.category]);
  await query("delete from public.shipping_methods where id=$1", [
    ids.shipping,
  ]);
  await query("delete from auth.users where id=any($1::uuid[])", [
    [
      ids.admin,
      ids.manager,
      ids.reader,
      ids.customer,
      ids.other,
      ids.inventory,
    ],
  ]);
  await query("delete from public.roles where id=$1", [ids.role]);
  await query("commit");
  await db.end();
}
