import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

export async function runVoucherChecks({
  url,
  ids,
  query,
  actor,
  denied,
  check,
  state,
  stock,
  detail,
  marker,
}) {
  const future = "2099-01-01T00:00:00.000Z";
  const past = "2000-01-01T00:00:00.000Z";
  const codeFor = () =>
    `TEST-${randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase()}`;
  const config = {
    bankBin: "970418",
    bankName: "BIDV",
    accountNumber: "7110428482",
    accountName: "TEST ACCOUNT ONLY",
    zaloUrl: "https://zalo.me/test-fixture",
  };
  const manage = async (action, data) =>
    (await query("select public.manage_vouchers($1,$2) result", [action, data]))
      .rows[0].result;
  const create = (code, options = {}) =>
    manage("save", {
      code,
      visibility: "public",
      discountType: "percent",
      value: 10,
      minOrder: 0,
      active: true,
      expiresAt: future,
      ...options,
    });
  const visible = async (user = null) =>
    (await query("select public.list_checkout_vouchers($1) result", [user]))
      .rows[0].result;
  const items = [{ variantId: ids.variant, quantity: 2 }];
  const shippingMethodId = ids.shipping;
  const request = (coupon, expectedTotal, options = {}) => ({
    idempotencyKey: randomUUID(),
    items,
    coupon,
    expectedTotal,
    shippingMethodId,
    name: marker,
    phone: "0901234567",
    address: "Địa chỉ kiểm thử",
    city: "test",
    ward: "Phường kiểm thử",
    paymentMethod: "bank_transfer",
    ...options,
  });
  const quote = async (
    coupon,
    user = ids.customer,
    extra = { shippingMethodId, city: "test" },
  ) =>
    (
      await query("select public.quote_checkout($1,$2,true) result", [
        { items, coupon, ...extra },
        user,
      ])
    ).rows[0].result;
  const place = async (input, user = ids.customer, run = query) =>
    (
      await run("select public.create_order($1,$2,$3,$3,true,$4) result", [
        input,
        user,
        "a".repeat(64),
        config,
      ])
    ).rows[0].result;

  await check(
    "voucher permissions, public discovery, account assignments and revocation",
    async () => {
      const publicCode = codeFor();
      const assignedCode = codeFor();
      for (const who of ["anon", "customer", "manager", "service"])
        await actor(who, () =>
          denied(() => manage("lookup", { email: "test@example.invalid" })),
        );
      for (const who of ["anon", "customer"])
        await actor(who, () => denied(() => visible(ids.other)));
      let assigned;
      await actor("admin", async () => {
        await create(` ${publicCode.toLowerCase()} `);
        await denied(() => create(publicCode), /VOUCHER_CODE_EXISTS/);
        assigned = await create(assignedCode, {
          visibility: "assigned",
          discountType: "fixed",
          value: 200,
        });
        const account = await manage("lookup", {
          email: `${marker}-customer@example.invalid`.toUpperCase(),
        });
        assert.equal(account.userId, ids.customer);
        await manage("grant", { id: assigned.id, userId: account.userId });
        await manage("grant", { id: assigned.id, userId: account.userId });
        assert.equal(
          (await manage("assignments", { id: assigned.id })).length,
          1,
        );
        assert.equal(
          (
            await manage("list", {
              search: assignedCode,
              status: "active",
              visibility: "assigned",
            })
          )[0].id,
          assigned.id,
        );
        await denied(
          () =>
            manage("save", {
              id: assigned.id,
              version: 99,
              discountType: "fixed",
              value: 200,
              minOrder: 0,
              active: true,
              expiresAt: future,
            }),
          /VOUCHER_EDIT_CONFLICT/,
        );
      });
      assert.ok(
        (await visible()).some((voucher) => voucher.code === publicCode),
      );
      assert.ok(
        (await visible(ids.customer)).some(
          (voucher) => voucher.code === assignedCode,
        ),
      );
      assert.ok(
        !(await visible(ids.other)).some(
          (voucher) => voucher.code === assignedCode,
        ),
      );
      await denied(() => quote(assignedCode, ids.other), /INVALID_VOUCHER/);
      await denied(() => quote(publicCode, null), /VOUCHER_LOGIN_REQUIRED/);
      assert.equal((await quote(assignedCode)).discount, 200);
      await actor("admin", () =>
        manage("revoke", { id: assigned.id, userId: ids.customer }),
      );
      await denied(
        () => place(request(assignedCode, 26800)),
        /INVALID_VOUCHER/,
      );
      assert.ok(
        !(await visible(ids.customer)).some(
          (voucher) => voucher.code === assignedCode,
        ),
      );
    },
  );

  await check(
    "voucher stacks after quantity price and product discount, triggers once and survives cancellation",
    async () => {
      const code = codeFor();
      let voucher;
      await query(
        "update public.products set discount_percent=25 where id=$1",
        [ids.product],
      );
      await query(
        "insert into public.price_tiers(variant_id,min_qty,price) values($1,2,901)",
        [ids.variant],
      );
      await actor("admin", async () => {
        voucher = await create(code);
      });
      const base = await quote(undefined, ids.customer, {});
      assert.equal(base.subtotal, 1352);
      const preview = await quote(code);
      assert.deepEqual(preview, {
        couponCode: code,
        subtotal: 1352,
        discount: 135,
        shippingFee: 25000,
        total: 26217,
      });
      const before = await stock();
      await denied(() => place(request(code, 27000)), /PRICE_CHANGED/);
      assert.equal(await stock(), before);
      const input = request(code.toLowerCase(), preview.total);
      const placed = await place(input);
      assert.equal(placed.couponCode, code);
      assert.equal(placed.items[0].unitPrice, 676);
      assert.equal(placed.discount, 135);
      await actor("admin", async () =>
        assert.equal((await detail(placed)).coupon_code, code),
      );
      assert.equal(
        (await visible(ids.customer)).find((voucher) => voucher.code === code)
          .used,
        true,
      );
      assert.equal(
        (await visible(ids.other)).find((voucher) => voucher.code === code)
          .used,
        false,
      );
      const second = await place(request(code, preview.total), ids.other);
      assert.notEqual(second.id, placed.id);
      await query("select public.cancel_order($1,$2,null,null)", [
        placed.code,
        ids.customer,
      ]);
      assert.equal((await state(placed)).status, "cancelled");
      await denied(() => place(request(code, preview.total)), /VOUCHER_USED/);
      await actor("admin", () =>
        manage("save", {
          id: voucher.id,
          version: voucher.version,
          discountType: "percent",
          value: 5,
          minOrder: 0,
          active: false,
          expiresAt: past,
        }),
      );
      const replay = await place({ ...input, coupon: ` ${code} ` });
      assert.equal(replay.id, placed.id);
      assert.equal(replay.discount, 135);
      await denied(
        () => place({ ...input, coupon: codeFor() }),
        /IDEMPOTENCY_PAYLOAD_CHANGED/,
      );
    },
  );

  await check(
    "voucher minimum, expiry, fixed cap and zero-total payment rules",
    async () => {
      const minimum = codeFor();
      const expired = codeFor();
      const fixed = codeFor();
      await actor("admin", async () => {
        await create(minimum, { minOrder: 2001 });
        await create(expired, { expiresAt: past });
        await create(fixed, { discountType: "fixed", value: 100000 });
      });
      await denied(() => quote(minimum), /VOUCHER_MINIMUM/);
      await denied(() => place(request(expired, 27000)), /VOUCHER_EXPIRED/);
      assert.ok(
        !(await visible(ids.customer)).some(
          (voucher) => voucher.code === expired,
        ),
      );
      assert.equal((await quote(fixed)).total, 25000);
      await query("update public.shipping_methods set fee=0 where id=$1", [
        ids.shipping,
      ]);
      await denied(
        () => place(request(fixed, 0)),
        /VOUCHER_ZERO_TRANSFER/,
      );
      await denied(
        () => place(request(fixed, 0, { paymentMethod: "cod" })),
        /PAYMENT_METHOD_UNSUPPORTED/,
      );
    },
  );

  const concurrentCode = codeFor();
  const connections = [
    new pg.Client({ connectionString: url }),
    new pg.Client({ connectionString: url }),
  ];
  const stockBefore = await stock();
  let couponId;
  try {
    await query("begin");
    await actor("admin", async () => {
      couponId = (await create(concurrentCode)).id;
    });
    await query("commit");
    await Promise.all(connections.map((connection) => connection.connect()));
    const outcomes = await Promise.allSettled(
      connections.map((connection) =>
        place(
          request(concurrentCode, 26800),
          ids.customer,
          connection.query.bind(connection),
        ),
      ),
    );
    assert.equal(
      outcomes.filter(({ status }) => status === "fulfilled").length,
      1,
    );
    assert.match(
      outcomes.find(({ status }) => status === "rejected").reason.message,
      /VOUCHER_USED/,
    );
    assert.equal(await stock(), stockBefore - 2);
    console.log(
      "PASS concurrency: two different checkout keys on the same account and voucher",
    );
  } finally {
    await Promise.all(
      connections.map((connection) => connection.end().catch(() => {})),
    );
    await query("rollback");
    if (couponId) {
      await query(
        "delete from private.voucher_redemptions where coupon_id=$1",
        [couponId],
      );
      await query(
        "delete from public.admin_audit_logs where entity_type='voucher' and entity_id=$1",
        [couponId],
      );
      await query("delete from public.coupons where id=$1", [couponId]);
    }
  }
}
