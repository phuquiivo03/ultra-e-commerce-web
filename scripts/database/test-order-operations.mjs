import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";

// Uses the existing P0 fixture lifecycle. Every ordinary check rolls back;
// committed race fixtures are removed by that harness's UUID-scoped cleanup.
export async function runP1Checks(h) {
  const {
    db,
    url,
    ids,
    query,
    order,
    actor,
    denied,
    check: baseCheck,
    state,
    stock,
    mutate,
    advance,
  } = h;
  const check = (name, fn) =>
    baseCheck(name, async () => {
      await query(
        "update public.order_email_outbox set status='sent' where status in ('pending','processing')",
      );
      await fn();
    });
  const op = async (o, action, payload = {}, version, client = db) =>
    client.query(
      "select public.admin_order_operations($1,$2,$3,$4::jsonb) result",
      [
        o.id,
        version ??
          (
            await client.query("select public.admin_order_detail($1) result", [
              o.id,
            ])
          ).rows[0].result.version,
        action,
        JSON.stringify(payload),
      ],
    );
  const read = async (o, client = db) =>
    (await client.query("select public.admin_order_p1($1) result", [o.id]))
      .rows[0].result;
  const item = async (o) =>
    (
      await query(
        "select id,quantity from public.order_items where order_id=$1",
        [o.id],
      )
    ).rows[0];
  const admin = (fn, client = db) => actor("admin", fn, client);
  const pack = async (o) => {
    await advance(o, ["confirm", "pack"]);
    return o;
  };
  const finish = async (o) => {
    const i = await item(o);
    await admin(() =>
      op(o, "check", { itemId: i.id, checkVersion: 0, quantity: i.quantity }),
    );
    await admin(() => op(o, "packed"));
  };
  const shipment = {
    kind: "carrier",
    carrier: "Viettel Post",
    tracking: "VN-TEST-001",
    url: "https://viettelpost.vn/tra-cuu",
    note: "Ghi chú vận chuyển bí mật",
  };
  const jobs = async (o) =>
    (
      await query(
        "select * from public.order_email_outbox where order_id=$1 order by created_at,id",
        [o.id],
      )
    ).rows;
  const claim = async (limit = 3, max = 5, client = db) =>
    (
      await actor(
        "service",
        () =>
          client.query("select public.claim_order_email_jobs($1,$2) result", [
            limit,
            max,
          ]),
        client,
      )
    ).rows[0].result;
  const complete = async (j, provider, error, retryable, max = 5) =>
    (
      await actor("service", () =>
        query(
          "select public.complete_order_email_job($1,$2,$3,$4,$5,$6) result",
          [j.id, j.processing_token, provider, error, retryable, max],
        ),
      )
    ).rows[0].result;

  await check(
    "P1: new tables deny direct customer/staff/service table access and worker RPCs deny staff",
    async () => {
      for (const table of [
        "order_item_packing_checks",
        "order_shipments",
        "order_email_outbox",
        "order_export_logs",
      ]) {
        assert.equal(
          (
            await query(
              "select relrowsecurity from pg_class where oid=$1::regclass",
              [`public.${table}`],
            )
          ).rows[0].relrowsecurity,
          true,
        );
        for (const role of ["anon", "authenticated", "service_role"])
          for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"])
            assert.equal(
              (
                await query("select has_table_privilege($1,$2,$3) allowed", [
                  role,
                  `public.${table}`,
                  privilege,
                ])
              ).rows[0].allowed,
              false,
            );
      }
      for (const who of ["anon", "customer", "reader", "admin"])
        await actor(who, () =>
          denied(() => query("select public.claim_order_email_jobs()")),
        );
      const o = await order();
      for (const who of ["anon", "customer", "inventory", "reader"])
        await actor(who, () => denied(() => op(o, "packed", {}, 0)));
    },
  );
  await check(
    "P1: packing initializes once, uses purchased snapshots and preserves checked progress",
    async () => {
      const o = await pack(await order());
      const i = await item(o);
      assert.equal((await admin(() => read(o))).checks.length, 1);
      await admin(() =>
        op(o, "check", { itemId: i.id, checkVersion: 0, quantity: 1 }),
      );
      await admin(() =>
        denied(
          () => mutate({ ...o, version: 3 }, "pack"),
          /INVALID_TRANSITION/,
        ),
      );
      const c = (await admin(() => read(o))).checks[0];
      assert.equal(c.checked_quantity, 1);
      assert.equal(c.version, 1);
      await query(
        "update public.product_variants set name='Tên mới',sku=$2 where id=$1",
        [ids.variant, `NEW-${ids.variant}`],
      );
      assert.notEqual(
        (
          await admin(() =>
            query("select public.admin_order_detail($1) result", [o.id]),
          )
        ).rows[0].result.items[0].variant_name,
        "Tên mới",
      );
    },
  );
  await check(
    "P1: invalid, negative, excessive, fractional and missing packing quantities are rejected",
    async () => {
      const o = await pack(await order());
      const i = await item(o);
      for (const quantity of [-1, 3, 1.5, null, "2"])
        await admin(() =>
          denied(
            () => op(o, "check", { itemId: i.id, checkVersion: 0, quantity }),
            /PACKING_QUANTITY/,
          ),
        );
      assert.equal((await admin(() => read(o))).checks[0].checked_quantity, 0);
    },
  );
  await check(
    "P1: incomplete checks and unresolved discrepancies block packing completion",
    async () => {
      const o = await pack(await order());
      const i = await item(o);
      await admin(() => denied(() => op(o, "packed"), /PACKING_INCOMPLETE/));
      await admin(() =>
        op(o, "check", { itemId: i.id, checkVersion: 0, quantity: 2 }),
      );
      await admin(() =>
        denied(
          () =>
            op(o, "discrepancy", {
              itemId: i.id,
              checkVersion: 1,
              type: "damaged",
              note: " ",
            }),
          /DISCREPANCY_NOTE_REQUIRED/,
        ),
      );
      await admin(() =>
        op(o, "discrepancy", {
          itemId: i.id,
          checkVersion: 1,
          type: "damaged",
          note: "Vỏ linh kiện bị hỏng",
        }),
      );
      await admin(() => denied(() => op(o, "packed"), /PACKING_INCOMPLETE/));
      await admin(() =>
        op(o, "resolve", {
          itemId: i.id,
          checkVersion: 2,
          note: "Đã kiểm tra lại linh kiện",
        }),
      );
      await admin(() => op(o, "packed"));
      assert.ok((await admin(() => read(o))).packed_at);
    },
  );
  await check(
    "P1: packed checks lock; reopening requires permission and reason and records an audit event",
    async () => {
      const o = await pack(await order());
      await finish(o);
      const i = await item(o);
      await admin(() =>
        denied(
          () => op(o, "check", { itemId: i.id, checkVersion: 1, quantity: 1 }),
          /PACKING_LOCKED/,
        ),
      );
      await actor("manager", () =>
        denied(() => op(o, "reopen", { reason: "Kiểm lại" })),
      );
      await admin(() =>
        denied(() => op(o, "reopen", { reason: "" }), /REOPEN_REASON_REQUIRED/),
      );
      await admin(() =>
        op(o, "reopen", { reason: "Kiểm tra lại trước bàn giao" }),
      );
      assert.equal((await admin(() => read(o))).packed_at, null);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_activity_logs where order_id=$1 and event_type='packing_reopened'",
            [o.id],
          )
        ).rows[0].n,
        1,
      );
    },
  );
  await check(
    "P1: P0 and P1 shipping paths enforce packing and shipment requirements in the database",
    async () => {
      const o = await pack(await order());
      await admin(() =>
        denied(
          () => mutate({ ...o, version: 2 }, "ship", shipment),
          /PACKING_INCOMPLETE/,
        ),
      );
      await finish(o);
      await admin(() =>
        denied(() => op(o, "handover", {}), /SHIPMENT_REQUIRED/),
      );
      await denied(
        () =>
          query("update public.orders set status='shipping' where id=$1", [
            o.id,
          ]),
        /SHIPMENT_REQUIRED/,
      );
      assert.equal((await jobs(o)).length, 1);
      await admin(() => op(o, "handover", shipment));
      assert.equal((await state(o)).status, "shipping");
      assert.ok((await admin(() => read(o))).shipment.handed_over_at);
      await admin(() =>
        denied(
          () => op(o, "reopen", { reason: "Quá muộn" }),
          /PACKING_NOT_EDITABLE/,
        ),
      );
    },
  );
  await check(
    "P1: unsafe tracking URLs and duplicate carrier tracking numbers roll back handover atomically",
    async () => {
      const a = await pack(await order()),
        b = await pack(await order());
      await finish(a);
      await finish(b);
      for (const url of [
        "http://viettelpost.vn/",
        "https://viettelpost.vn.evil.test/",
        "https://evil.test/",
        "https://u@viettelpost.vn/",
        "https://viettelpost.vn:443/",
        "javascript:alert(1)",
      ])
        await admin(() =>
          denied(
            () => op(a, "handover", { ...shipment, url }),
            /TRACKING_URL_INVALID/,
          ),
        );
      await admin(() => op(a, "handover", shipment));
      await admin(() =>
        denied(() => op(b, "handover", shipment), /duplicate key/),
      );
      assert.equal((await state(b)).status, "packing");
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_shipments where order_id=$1",
            [b.id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await check(
    "P1: unpaid bank prerequisite rolls back the shipment; local pickup needs no invented code",
    async () => {
      const o = await pack(await order());
      await finish(o);
      await query(
        "update public.orders set payment_method='bank_transfer' where id=$1",
        [o.id],
      );
      await admin(() =>
        denied(() => op(o, "handover", shipment), /BANK_PAYMENT_REQUIRED/),
      );
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_shipments where order_id=$1",
            [o.id],
          )
        ).rows[0].n,
        0,
      );
      await query("update public.orders set payment_method='cod' where id=$1", [
        o.id,
      ]);
      await admin(() =>
        op(o, "handover", { kind: "pickup", carrier: "Cửa hàng VOLT Store" }),
      );
      assert.equal((await admin(() => read(o))).shipment.tracking_number, null);
    },
  );
  await check(
    "P1: shipment correction audits changes, preserves totals and address, and sends no automatic duplicate",
    async () => {
      const o = await pack(await order());
      await finish(o);
      await admin(() => op(o, "handover", shipment));
      const before = (
        await query(
          "select total,address,shipping_fee from public.orders where id=$1",
          [o.id],
        )
      ).rows[0];
      await actor("reader", () => denied(() => op(o, "shipment", shipment)));
      await admin(() =>
        op(o, "shipment", { ...shipment, tracking: "VN-CORRECTED" }),
      );
      assert.deepEqual(
        (
          await query(
            "select total,address,shipping_fee from public.orders where id=$1",
            [o.id],
          )
        ).rows[0],
        before,
      );
      assert.equal((await jobs(o)).length, 2);
      await advance(o, ["complete"]);
      assert.ok((await admin(() => read(o))).shipment.delivered_at);
      await admin(() =>
        denied(() => op(o, "shipment", shipment), /SHIPMENT_NOT_EDITABLE/),
      );
    },
  );
  await check(
    "P1: authorized customer DTO exposes only safe shipment fields; guest ownership remains required",
    async () => {
      const o = await pack(await order("cod", ids.customer));
      await finish(o);
      await admin(() => op(o, "handover", shipment));
      const dto = (
        await query("select public.get_order($1,$2,null,null) result", [
          o.code,
          ids.customer,
        ])
      ).rows[0].result;
      assert.equal(dto.shipment.trackingNumber, shipment.tracking);
      assert.deepEqual(Object.keys(dto.shipment).sort(), [
        "carrier",
        "estimatedDeliveryAt",
        "trackingNumber",
        "trackingUrl",
      ]);
      assert.ok(!JSON.stringify(dto).includes(shipment.note));
      assert.equal(
        (
          await query("select public.get_order($1,$2,null,null) result", [
            o.code,
            ids.other,
          ])
        ).rows[0].result,
        null,
      );
    },
  );
  await check(
    "P1: cancelled and delivered orders reject packing edits and cross-order item writes",
    async () => {
      const a = await pack(await order()),
        b = await pack(await order());
      const i = await item(a);
      await admin(() =>
        denied(
          () => op(b, "check", { itemId: i.id, checkVersion: 0, quantity: 2 }),
          /ORDER_NOT_FOUND/,
        ),
      );
      await admin(() =>
        mutate({ ...a, version: 2 }, "cancel", { reason: "Hủy thử" }),
      );
      await admin(() =>
        denied(
          () => op(a, "check", { itemId: i.id, checkVersion: 0, quantity: 2 }),
          /PACKING_NOT_EDITABLE/,
        ),
      );
      await finish(b);
      await admin(() => op(b, "handover", shipment));
      await advance(b, ["complete"]);
      await admin(() => denied(() => op(b, "packed"), /PACKING_NOT_EDITABLE/));
    },
  );
  await check(
    "P1: bulk RPC requires both permissions, rejects duplicate and concurrent stale transitions, and preserves inventory",
    async () => {
      const a = await order(),
        b = await order("bank_transfer");
      const before = await stock();
      const bulk = (o, action = "confirm", version = 0) =>
        query("select public.admin_bulk_order_item($1,$2,$3)", [
          o.id,
          version,
          action,
        ]);
      await actor("reader", () => denied(() => bulk(a)));
      await admin(() => bulk(a));
      await admin(() => denied(() => bulk(a), /ORDER_CONFLICT/));
      await admin(() => denied(() => bulk(b), /BANK_PAYMENT_REQUIRED/));
      await admin(() => bulk(a, "pack", 1));
      assert.equal((await admin(() => read(a))).checks.length, 1);
      await query(
        "delete from public.role_permissions where role_id=(select id from public.roles where name='admin') and permission_id=(select id from public.permissions where name='orders.confirm')",
      );
      await admin(() => denied(() => bulk(b)));
      assert.equal(await stock(), before);
    },
  );
  await check(
    "P1: documents validate the entire selection, retain snapshots, omit internal notes and never change stock",
    async () => {
      const a = await pack(await order()),
        b = await order();
      const before = await stock();
      const docs = (ids, kind) =>
        query("select public.admin_order_documents($1,$2) result", [ids, kind]);
      await admin(() =>
        denied(
          () => docs([a.id, b.id], "picking"),
          /DOCUMENT_SELECTION_INVALID/,
        ),
      );
      await actor("reader", () => denied(() => docs([a.id], "picking")));
      await admin(() =>
        mutate({ ...a, version: 2 }, "note", {
          content: "Ghi chú nội bộ không được in",
        }),
      );
      for (const kind of ["picking", "packing", "order"]) {
        const d = (await admin(() => docs([a.id], kind))).rows[0].result;
        assert.equal(d[0].items[0].quantity, 2);
        assert.ok(!JSON.stringify(d).includes("Ghi chú nội bộ không được in"));
        assert.equal(d[0].items[0].price, kind === "order" ? 1000 : null);
      }
      assert.equal(await stock(), before);
    },
  );
  await check(
    "P1: selected and filtered exports use historical prices, limits, restricted PII and audit counts",
    async () => {
      const a = await order();
      const exp = (chosen, filters = {}, max = 5000, items = 20000) =>
        query("select public.admin_order_export($1,$2,$3,$4,$5) result", [
          chosen,
          JSON.stringify(filters),
          a.code,
          max,
          items,
        ]);
      await actor("reader", () => denied(() => exp([a.id])));
      await actor("manager", () => denied(() => exp([a.id])));
      assert.equal(
        (await admin(() => exp([a.id]))).rows[0].result.orders[0].items[0]
          .price,
        1000,
      );
      assert.equal(
        (await admin(() => exp(null))).rows[0].result.orders.length,
        1,
      );
      await admin(() => denied(() => exp([a.id], {}, 5001), /EXPORT_LIMIT/));
      await admin(() => denied(() => exp([], {}), /EXPORT_SELECTION_INVALID/));
      await query(
        "insert into public.role_permissions(role_id,permission_id) select $1,id from public.permissions where name='orders.export'",
        [ids.role],
      );
      const dto = (await actor("reader", () => exp([a.id]))).rows[0].result;
      assert.equal(dto.pii, false);
      assert.equal(dto.orders[0].email, null);
      assert.equal(dto.orders[0].address, null);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_export_logs where actor_id=$1",
            [ids.reader],
          )
        ).rows[0].n,
        1,
      );
    },
  );
  await check(
    "P1: only eligible transitions enqueue once; email content contains no private cancellation reason",
    async () => {
      const o = await order();
      assert.equal((await jobs(o)).length, 0);
      await advance(o, ["confirm", "pack"]);
      assert.equal((await jobs(o)).length, 1);
      await admin(() =>
        denied(
          () => mutate({ ...o, version: 2 }, "confirm"),
          /INVALID_TRANSITION/,
        ),
      );
      assert.equal((await jobs(o)).length, 1);
      await admin(() =>
        mutate({ ...o, version: 2 }, "cancel", { reason: "Bí mật vận hành" }),
      );
      const outbox = await jobs(o);
      assert.equal(outbox.length, 2);
      assert.ok(!JSON.stringify(outbox).includes("Bí mật vận hành"));
      assert.equal((await state(o)).status, "cancelled");
    },
  );
  await check(
    "P1: email retries back off, preserve rendered content, fence stale tokens and stop at the attempt limit",
    async () => {
      const o = await order();
      await advance(o, ["confirm"]);
      let j = (await claim(1, 2))[0];
      const content = {
        subject: "Thông báo",
        html: "<p>Nội dung</p>",
        text: "Nội dung",
      };
      const prepare = (value) =>
        actor("service", () =>
          query(
            "select public.prepare_order_email_job($1,$2,$3::jsonb) result",
            [j.id, j.processing_token, JSON.stringify(value)],
          ),
        );
      assert.deepEqual((await prepare(content)).rows[0].result, content);
      assert.deepEqual(
        (await prepare({ ...content, text: "Mới" })).rows[0].result,
        content,
      );
      assert.equal(
        await complete(
          { ...j, processing_token: randomUUID() },
          null,
          "network_error",
          true,
          2,
        ),
        false,
      );
      assert.equal(await complete(j, null, "network_error", true, 2), true);
      assert.equal((await jobs(o))[0].status, "pending");
      assert.ok(new Date((await jobs(o))[0].next_attempt_at) > new Date());
      await query(
        "update public.order_email_outbox set next_attempt_at=now()-interval '1 second' where id=$1",
        [j.id],
      );
      j = (await claim(1, 2))[0];
      await complete(j, null, "network_error", true, 2);
      assert.equal((await jobs(o))[0].status, "failed");
      assert.equal((await jobs(o))[0].attempt_count, 2);
      await admin(() => op(o, "email_retry", { jobId: j.id }));
      assert.equal((await jobs(o))[0].attempt_count, 2);
      assert.equal((await claim(1, 2))[0].attempt_count, 3);
      assert.equal((await state(o)).status, "confirmed");
    },
  );
  await check(
    "P1: abandoned email leases recover, permanent failures stop, expired idempotency cannot retry",
    async () => {
      const o = await order();
      await advance(o, ["confirm"]);
      const first = (await claim(1))[0];
      assert.equal((await claim(1)).length, 0);
      await query(
        "update public.order_email_outbox set processing_started_at=now()-interval '11 minutes' where id=$1",
        [first.id],
      );
      const second = (await claim(1))[0];
      assert.equal(first.id, second.id);
      assert.notEqual(first.processing_token, second.processing_token);
      assert.equal(await complete(first, "provider-old", null, false), false);
      await complete(second, null, "provider_rejected", false);
      assert.equal((await jobs(o))[0].status, "failed");
      await query(
        "update public.order_email_outbox set first_attempt_at=now()-interval '24 hours' where id=$1",
        [first.id],
      );
      await admin(() =>
        denied(
          () => op(o, "email_retry", { jobId: first.id }),
          /EMAIL_IDEMPOTENCY_EXPIRED/,
        ),
      );
    },
  );
  await check(
    "P1: intentional resends require dedicated permission, current status and cooldown; failed retries reuse the job",
    async () => {
      const o = await order();
      await advance(o, ["confirm"]);
      const j = (await claim(1))[0];
      await complete(j, "provider-accepted", null, false);
      await actor("manager", () =>
        denied(() => op(o, "email_resend", { jobId: j.id, confirmed: true })),
      );
      await admin(() =>
        op(o, "email_resend", { jobId: j.id, confirmed: true }),
      );
      assert.equal((await jobs(o)).length, 2);
      await admin(() =>
        denied(
          () => op(o, "email_resend", { jobId: j.id, confirmed: true }),
          /EMAIL_RATE_LIMIT/,
        ),
      );
      await advance(o, ["pack"]);
      await admin(() =>
        denied(
          () => op(o, "email_resend", { jobId: j.id, confirmed: true }),
          /EMAIL_STATUS_OUTDATED/,
        ),
      );
    },
  );
  const submit = async (o, checks, version = 2, client = db) =>
    (
      await client.query(
        "select public.admin_submit_order_packing($1,$2,$3::jsonb) result",
        [o.id, version, JSON.stringify(checks)],
      )
    ).rows[0].result;
  const draft = async (o, quantity) =>
    (
      await query(
        "select i.id,c.version from public.order_items i join public.order_item_packing_checks c on c.order_item_id=i.id where i.order_id=$1 order by i.id",
        [o.id],
      )
    ).rows.map((c) => ({
      itemId: c.id,
      checkVersion: Number(c.version),
      quantity,
      discrepancyType: null,
      discrepancyNote: null,
    }));
  await check(
    "Packing submit: incomplete quantities save once and report authoritative shortages; complete quantities pack atomically",
    async () => {
      const o = await pack(await order());
      const before = await stock();
      const rows = await draft(o, 1);
      const first = await admin(() => submit(o, rows));
      assert.equal(first.completed, false);
      assert.equal(first.packedAt, null);
      assert.equal(first.issues.length, 1);
      assert.equal(first.issues[0].required_quantity, 2);
      assert.equal(first.issues[0].checked_quantity, 1);
      assert.equal((await admin(() => read(o))).checks[0].checked_quantity, 1);
      const completed = await admin(() =>
        submit(
          o,
          [{ ...rows[0], checkVersion: first.checks[0].version, quantity: 2 }],
          first.version,
        ),
      );
      assert.equal(completed.completed, true);
      assert.ok(completed.packedAt);
      assert.deepEqual(completed.issues, []);
      assert.equal((await state(o)).status, "packing");
      assert.equal(await stock(), before);
      assert.equal(
        (
          await query(
            "select count(*)::int n from public.order_activity_logs where order_id=$1 and event_type='packing_completed'",
            [o.id],
          )
        ).rows[0].n,
        1,
      );
      await admin(() =>
        denied(
          () => submit(o, [{ ...rows[0], quantity: 2 }], completed.version),
          /PACKING_LOCKED/,
        ),
      );
    },
  );
  await check(
    "Packing submit: malformed, missing, excessive and stale checks cannot partially write",
    async () => {
      const o = await pack(await order());
      const rows = await draft(o, 1);
      for (const quantity of [-1, 3, 1.5, null, "1"])
        await admin(() =>
          denied(
            () => submit(o, [{ ...rows[0], quantity }]),
            /PACKING_QUANTITY/,
          ),
        );
      for (const selection of [
        null,
        [],
        [rows[0], rows[0]],
        [{ ...rows[0], itemId: randomUUID() }],
      ])
        await admin(() =>
          denied(() => submit(o, selection), /PACKING_SELECTION_INVALID/),
        );
      await admin(() =>
        denied(
          () => submit(o, [{ ...rows[0], checkVersion: 99 }]),
          /ORDER_CONFLICT/,
        ),
      );
      await admin(() => denied(() => submit(o, rows, 1), /ORDER_CONFLICT/));
      assert.equal((await admin(() => read(o))).checks[0].checked_quantity, 0);
      assert.equal((await state(o)).version, "2");
    },
  );
  await check(
    "Packing submit: unresolved discrepancy saves on completion attempt and needs an explanation to resolve",
    async () => {
      const o = await pack(await order());
      const rows = await draft(o, 2);
      const first = await admin(() =>
        submit(o, [
          {
            ...rows[0],
            discrepancyType: "damaged",
            discrepancyNote: "Linh kiện bị hỏng",
          },
        ]),
      );
      assert.equal(first.completed, false);
      assert.equal(first.issues[0].discrepancy_type, "damaged");
      const next = { ...rows[0], checkVersion: first.checks[0].version };
      await admin(() =>
        denied(
          () => submit(o, [next], first.version),
          /DISCREPANCY_NOTE_REQUIRED/,
        ),
      );
      assert.equal(
        (await admin(() => read(o))).checks[0].discrepancy_type,
        "damaged",
      );
      const final = await admin(() =>
        submit(
          o,
          [{ ...next, resolutionNote: "Đã kiểm tra lại linh kiện" }],
          first.version,
        ),
      );
      assert.equal(final.completed, true);
      assert.equal(final.checks[0].discrepancy_type, null);
    },
  );
  await check(
    "Packing submit: every line is checked before any update and forged item identities are rejected",
    async () => {
      const o = await pack(await order());
      await query(
        "insert into public.order_items(order_id,product_id,variant_id,product_name,variant_name,sku_snapshot,price,quantity) select order_id,product_id,variant_id,product_name,variant_name,sku_snapshot,price,quantity from public.order_items where order_id=$1 limit 1",
        [o.id],
      );
      await query(
        "insert into public.order_item_packing_checks(order_item_id) select id from public.order_items where order_id=$1 on conflict do nothing",
        [o.id],
      );
      const rows = await draft(o, 2);
      assert.equal(rows.length, 2);
      await admin(() =>
        denied(
          () => submit(o, [rows[0], { ...rows[1], checkVersion: 99 }]),
          /ORDER_CONFLICT/,
        ),
      );
      assert.ok(
        (await admin(() => read(o))).checks.every(
          (c) => c.checked_quantity === 0,
        ),
      );
      const result = await admin(() => submit(o, rows));
      assert.equal(result.completed, true);
      assert.equal(result.checks.length, 2);
    },
  );
  await check(
    "Packing submit: permission checks and terminal-state guards remain enforced",
    async () => {
      const o = await pack(await order());
      const rows = await draft(o, 2);
      for (const who of ["anon", "customer", "reader", "inventory", "service"])
        await actor(who, () => denied(() => submit(o, rows)));
      await admin(() =>
        mutate({ ...o, version: 2 }, "cancel", { reason: "Hủy kiểm thử" }),
      );
      await admin(() =>
        denied(() => submit(o, rows, 3), /PACKING_NOT_EDITABLE/),
      );
    },
  );
  // Real simultaneous connections exercise lock/version fencing and SKIP LOCKED.
  for (const race of ["checklist", "packing submit", "email claim"]) {
    await query("begin");
    await query(
      "update public.order_email_outbox set status='sent' where status in ('pending','processing')",
    );
    const o = await order();
    await advance(
      o,
      race !== "email claim" ? ["confirm", "pack"] : ["confirm"],
    );
    const s = await state(o);
    const i = await item(o);
    await query("commit");
    const clients = await Promise.all(
      [0, 1].map(async () => {
        const c = new pg.Client({ connectionString: url });
        await c.connect();
        return c;
      }),
    );
    try {
      const outcomes = await Promise.all(
        clients.map(async (c) => {
          await c.query("begin");
          try {
            const result =
              race === "checklist"
                ? await admin(
                    () =>
                      op(
                        o,
                        "check",
                        { itemId: i.id, checkVersion: 0, quantity: 2 },
                        s.version,
                        c,
                      ),
                    c,
                  )
                : race === "packing submit"
                  ? await admin(
                      () =>
                        submit(
                          o,
                          [{ itemId: i.id, checkVersion: 0, quantity: 2 }],
                          s.version,
                          c,
                        ),
                      c,
                    )
                  : await claim(1, 5, c);
            await c.query("commit");
            return { ok: true, result };
          } catch (error) {
            await c.query("rollback");
            return { ok: false, error: error.message };
          }
        }),
      );
      if (race !== "email claim") {
        assert.equal(outcomes.filter((r) => r.ok).length, 1);
        assert.match(outcomes.find((r) => !r.ok).error, /ORDER_CONFLICT/);
      } else {
        const claimed = outcomes.flatMap((r) => r.result ?? []);
        assert.equal(new Set(claimed.map((j) => j.id)).size, claimed.length);
        assert.ok(claimed.length >= 1);
      }
      await check(
        `P1: simultaneous ${race} operations are fenced`,
        async () => {},
      );
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  }
}
