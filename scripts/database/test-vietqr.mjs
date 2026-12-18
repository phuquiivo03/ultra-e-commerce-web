import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import pg from "pg";

export async function runVietQrChecks(h) {
  const {
    db,
    url,
    ids,
    query,
    actor,
    denied,
    check,
    state,
    stock,
    mutate,
    list,
  } = h;
  const bank = {
    bankBin: "970418",
    bankName: "BIDV",
    accountNumber: "7110428482",
    accountName: "TEST ACCOUNT ONLY",
    zaloUrl: "https://zalo.me/test-fixture",
  };
  const hash = createHash("sha256").update(randomUUID()).digest("hex");
  const input = (method = "bank_transfer") => ({
    idempotencyKey: randomUUID(),
    items: [{ variantId: ids.variant, quantity: 2 }],
    name: "VietQR kiểm thử",
    phone: "0901234567",
    email: "vietqr@example.invalid",
    address: "Địa chỉ kiểm thử",
    city: "test",
    ward: "Phường kiểm thử",
    shippingMethodId: ids.shipping,
    paymentMethod: method,
    expectedTotal: 27000,
  });
  const create = async (request = input(), config = bank, user = null) =>
    (
      await query(
        "select public.create_order($1::jsonb,$2,$3,$3,true,$4::jsonb) result",
        [JSON.stringify(request), user, hash, JSON.stringify(config)],
      )
    ).rows[0].result;
  const read = async (o, user = null, session = hash, proof = null) =>
    (
      await query("select public.get_order($1,$2,$3,$4) result", [
        o.code,
        user,
        session,
        proof,
      ])
    ).rows[0].result;
  const report = async (o, user = null, session = hash, proof = null) =>
    (
      await query("select public.report_bank_transfer($1,$2,$3,$4) result", [
        o.code,
        user,
        session,
        proof,
      ])
    ).rows[0].result;
  const payment = {
    amount: 27000,
    reference: "VIETQR-TEST-001",
    verified: true,
    note: "Ghi chú nội bộ",
  };
  const confirm = (o, payload = payment, client = db) =>
    actor(
      "admin",
      () => mutate(o, "confirm_bank_transfer", payload, client),
      client,
    );
  await check(
    "VietQR: COD, online/VNPay and missing bank config are rejected",
    async () => {
      for (const method of ["cod", "vnpay", "online"])
        await denied(() => create(input(method)), /PAYMENT_METHOD_UNSUPPORTED/);
      for (const config of [
        null,
        {},
        { ...bank, accountName: "" },
        { ...bank, zaloUrl: "https://evil.example/zalo.me/test" },
        { ...bank, zaloUrl: "https://zalo.me.evil.example/g/test" },
        { ...bank, zaloUrl: "https://zalo.me/g/" },
        { ...bank, zaloUrl: "https://zalo.me/g/test/extra" },
        { ...bank, zaloUrl: "https://zalo.me/g/test?redirect=evil" },
        { ...bank, zaloUrl: "//zalo.me/g/test" },
        { ...bank, extra: "secret" },
      ])
        await denied(
          () => create(input(), config),
          /PAYMENT_CONFIGURATION_REQUIRED/,
        );
    },
  );
  await check(
    "VietQR: Zalo group links survive order creation and payment snapshots",
    async () => {
      const groupBank = {
        ...bank,
        zaloUrl: "https://zalo.me/g/2ifzjzuwrf2ckcfbmpzp",
      };
      const order = await create(input(), groupBank);
      assert.deepEqual((await read(order)).paymentBank, groupBank);
    },
  );
  await check(
    "VietQR: authoritative amount, immutable destination, unique reference and retry idempotency",
    async () => {
      const before = await stock();
      const request = {
        ...input(),
        total: 1,
        bankAccount: "evil",
        payment_status: "paid",
        paymentConfig: { ...bank, accountNumber: "00000000" },
      };
      const o = await create(request);
      const d = await read(o);
      assert.equal(d.total, 27000);
      assert.equal(d.status, "new");
      assert.equal(d.paymentStatus, "pending");
      assert.deepEqual(d.paymentBank, bank);
      assert.match(d.paymentReference, /^MM[A-F0-9]{20}$/);
      assert.equal(d.code.length, 35);
      assert.equal(
        (await create(request, { ...bank, accountNumber: "1234567890" })).id,
        o.id,
      );
      assert.equal((await create(request, null)).id, o.id);
      assert.deepEqual((await read(o)).paymentBank, bank);
      assert.equal(await stock(), before - 2);
      assert.notEqual(
        (await read(await create())).paymentReference,
        d.paymentReference,
      );
      await denied(
        () => create({ ...input(), expectedTotal: 1 }),
        /PRICE_CHANGED/,
      );
      assert.equal(
        (await actor("admin", () => list({}, d.paymentReference))).orders[0].id,
        o.id,
      );
    },
  );
  await check(
    "VietQR: ownership, secure guest proof and client REST grants protect payment details and reporting",
    async () => {
      const o = await create();
      assert.equal(await read(o, null, null, null), null);
      assert.equal(await read(o, ids.other, null, null), null);
      await denied(() => report(o, null, null, null), /ORDER_NOT_FOUND/);
      assert.equal((await read(o, null, null, hash)).id, o.id);
      const owned = await create(input(), bank, ids.customer);
      assert.equal(await read(owned, null, hash, hash), null);
      assert.equal((await read(owned, ids.customer, null, null)).id, owned.id);
      for (const who of ["anon", "customer"])
        await actor(who, () => denied(() => report(o), /permission denied/));
      for (const name of [
        "create_order_before_vietqr(jsonb,uuid,text,text,boolean)",
        "admin_mutate_order_before_vietqr(uuid,bigint,text,jsonb)",
      ])
        assert.equal(
          (
            await query(
              "select has_function_privilege('authenticated',$1,'execute') ok",
              [`private.${name}`],
            )
          ).rows[0].ok,
          false,
        );
    },
  );
  await check(
    "VietQR: transfer reports persist once without payment, stock, confirmation or success email changes",
    async () => {
      const o = await create();
      const before = await stock();
      const first = await report(o),
        second = await report(o);
      assert.ok(first.paymentReportedAt);
      assert.equal(first.paymentReportedAt, second.paymentReportedAt);
      assert.equal(first.paymentStatus, "pending");
      assert.equal(first.status, "new");
      assert.equal(await stock(), before);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_activity_logs where order_id=$1 and event_type='payment_reported'",
            [o.id],
          )
        ).rows[0].n,
        1,
      );
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_email_outbox where order_id=$1",
            [o.id],
          )
        ).rows[0].n,
        0,
      );
      const filtered = await actor("admin", () =>
        list({ paymentReported: "yes" }),
      );
      assert.ok(filtered.orders.some((row) => row.id === o.id));
      await actor("admin", () =>
        denied(
          () => mutate({ ...o, version: 1 }, "cancel", { reason: "Kiểm thử" }),
          /REPORTED_PAYMENT_REVIEW_REQUIRED/,
        ),
      );
    },
  );
  await check(
    "VietQR: both financial and order permissions are required; generic bulk cannot confirm pending transfers",
    async () => {
      const o = await create();
      for (const who of ["manager", "reader", "customer", "service"])
        await actor(who, () =>
          denied(() => mutate(o, "confirm_bank_transfer", payment)),
        );
      await query(
        "delete from public.role_permissions where role_id=(select id from public.roles where name='admin') and permission_id=(select id from public.permissions where name='orders.confirm')",
      );
      await denied(() => confirm(o));
      await actor("admin", () =>
        denied(() =>
          query("select public.admin_bulk_order_item($1,0,'confirm')", [o.id]),
        ),
      );
    },
  );
  await check(
    "VietQR: amount mismatches, unverified input, duplicates and cancelled orders do not partially confirm",
    async () => {
      const a = await create(),
        b = await create();
      for (const amount of [0, 26999, 27001, 27000.5])
        await denied(
          () => confirm(a, { ...payment, amount }),
          /PAYMENT_AMOUNT_MISMATCH/,
        );
      await denied(
        () => confirm(a, { ...payment, verified: false }),
        /PAYMENT_VERIFICATION_REQUIRED/,
      );
      await denied(
        () => confirm(a, { ...payment, reference: "" }),
        /PAYMENT_REFERENCE_REQUIRED/,
      );
      await confirm(a);
      await denied(
        () => confirm(b, { ...payment, reference: " vietqr-test-001 " }),
        /PAYMENT_REFERENCE_DUPLICATE|duplicate key/,
      );
      assert.equal((await state(b)).status, "new");
      assert.equal((await state(b)).payment_status, "pending");
      await actor("admin", () =>
        mutate(b, "cancel", { reason: "Kiểm thử hủy" }),
      );
      await denied(
        () =>
          confirm({ ...b, version: 1 }, { ...payment, reference: "DIFFERENT" }),
        /ORDER_NOT_PAYABLE/,
      );
    },
  );
  await check(
    "VietQR: atomic confirmation records one payment, one email, no second stock deduction, and safe customer DTO",
    async () => {
      const o = await create();
      const before = await stock();
      const first = await confirm(o),
        again = await confirm(o);
      assert.deepEqual(first.rows, again.rows);
      const s = await state(o);
      assert.equal(s.status, "confirmed");
      assert.equal(s.payment_status, "paid");
      assert.equal(await stock(), before);
      const p = (
        await query(
          "select * from public.order_payment_confirmations where order_id=$1",
          [o.id],
        )
      ).rows;
      assert.equal(p.length, 1);
      assert.equal(p[0].receiving_account_scope, "970418:7110428482");
      assert.equal(p[0].confirmed_by, ids.admin);
      const emails = (
        await query(
          "select * from public.order_email_outbox where order_id=$1",
          [o.id],
        )
      ).rows;
      assert.equal(emails.length, 1);
      assert.equal(emails[0].email_type, "confirmed");
      assert.equal(emails[0].template_payload.paymentPaid, true);
      const d = await read(o);
      assert.ok(d.paymentVerifiedAt);
      assert.equal(d.confirmedAt !== null, true);
      assert.ok(!JSON.stringify(d).includes("Ghi chú nội bộ"));
      await denied(() => report(o), /ORDER_NOT_PAYABLE/);
    },
  );
  await check(
    "VietQR: configurable review filter includes reported transfers without automatic cancellation",
    async () => {
      const o = await create();
      await report(o);
      await query(
        "update public.orders set created_at=clock_timestamp()-interval '3 hours' where id=$1",
        [o.id],
      );
      const due = await actor("admin", () =>
        list({ paymentReview: "due", reviewHours: 2 }),
      );
      assert.ok(due.orders.some((row) => row.id === o.id));
      const orderData = await read(o);
      const exported = await actor("admin", () =>
        query("select public.admin_order_export(null,$1::jsonb,$2) result", [
          JSON.stringify({ paymentReview: "due", reviewHours: 2 }),
          orderData.paymentReference,
        ]),
      );
      assert.equal(exported.rows[0].result.orders.length, 1);
      assert.equal(exported.rows[0].result.orders[0].code, o.code);
      const notDue = await actor("admin", () =>
        list({ paymentReview: "due", reviewHours: 4 }),
      );
      assert.ok(!notDue.orders.some((row) => row.id === o.id));
      assert.equal((await state(o)).status, "new");
    },
  );
  await check(
    "VietQR: historical new+paid orders confirm without fabricating references or duplicate verification",
    async () => {
      const o = await create();
      await query(
        "update public.orders set payment_bank_snapshot=null,payment_reference=null,payment_status='paid' where id=$1",
        [o.id],
      );
      await actor("admin", () => mutate(o, "confirm"));
      assert.equal((await read(o)).paymentReference, null);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_payment_confirmations where order_id=$1",
            [o.id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  // Committed orders are visible to independent connections. Only isolated local
  // fixtures are touched; the parent harness removes them in its finally block.
  for (const scenario of [
    "confirm-retry",
    "confirm-cancel",
    "duplicate-reference",
  ]) {
    const a = await create();
    const b = scenario === "duplicate-reference" ? await create() : a;
    await check(`VietQR concurrency: ${scenario}`, async () => {
      const clients = [
        new pg.Client({ connectionString: url }),
        new pg.Client({ connectionString: url }),
      ];
      await Promise.all(clients.map((c) => c.connect()));
      const before = await stock();
      try {
        const outcomes = await Promise.allSettled(
          clients.map(async (c, index) => {
            await c.query("begin");
            await c.query("set local statement_timeout='10s'");
            try {
              const result = await actor(
                "admin",
                () =>
                  mutate(
                    index ? b : a,
                    scenario === "confirm-cancel" && index
                      ? "cancel"
                      : "confirm_bank_transfer",
                    scenario === "confirm-cancel" && index
                      ? { reason: "Hủy kiểm thử" }
                      : { ...payment, reference: `CONCURRENT-${scenario}` },
                    c,
                  ),
                c,
              );
              await c.query("commit");
              return result.rows;
            } catch (error) {
              await c.query("rollback");
              throw error;
            }
          }),
        );
        if (scenario === "confirm-retry") {
          assert.equal(
            outcomes.filter((r) => r.status === "fulfilled").length,
            2,
          );
          assert.equal(await stock(), before);
        } else
          assert.equal(
            outcomes.filter((r) => r.status === "fulfilled").length,
            1,
          );
        const receipts = (
          await query(
            "select count(*)::int n from public.order_payment_confirmations where order_id=any($1::uuid[])",
            [[a.id, b.id]],
          )
        ).rows[0].n;
        assert.ok(receipts <= 1);
        if (scenario === "confirm-cancel") {
          const s = await state(a);
          assert.ok(
            (s.status === "cancelled" && s.payment_status === "pending") ||
              (s.status === "confirmed" && s.payment_status === "paid"),
          );
        }
      } finally {
        await Promise.all(clients.map((c) => c.end()));
      }
    });
  }
}
