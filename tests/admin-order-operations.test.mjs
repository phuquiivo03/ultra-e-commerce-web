import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unzipSync, strFromU8 } from "fflate";
import { loadLocalTypeScript } from "./load-typescript.mjs";
import { loadServer } from "./admin-orders/load-server.mjs";

const operations = loadLocalTypeScript("src/lib/admin/orders/operations.ts");
const { runOrderBatch } = loadLocalTypeScript("src/lib/admin/orders/bulk.ts");
const { orderStatusEmail } = loadLocalTypeScript(
  "src/lib/email/templates/order-status.ts",
);
const { createOrderWorkbook } = loadLocalTypeScript(
  "src/lib/admin/orders/export.ts",
);
test("picking preserves authoritative variants, legacy snapshots and per-order allocations", () => {
  const item = (id, variantId, sku, variant, quantity) => ({
    id,
    variantId,
    sku,
    variant,
    name: "Cùng tên sản phẩm",
    quantity,
  });
  const rows = operations.aggregatePicking([
    {
      code: "A",
      items: [
        item("1", "v1", "OLD-SKU", "USB-C", 2),
        item("2", "v2", "OTHER-SKU", "Micro", 1),
        item("3", null, "LEGACY", "Đỏ", 2),
        item("4", null, null, null, 4),
      ],
    },
    {
      code: "B",
      items: [
        item("5", "v1", "RENAMED-SKU", "USB-C", 3),
        item("6", null, "LEGACY", "Xanh", 1),
        item("7", null, "LEGACY", "Đỏ", 3),
        item("8", null, null, null, 1),
      ],
    },
  ]);
  assert.equal(rows.length, 6);
  const v = rows.find((r) => r.key === "variant:v1");
  assert.equal(v.quantity, 5);
  assert.equal(v.sku, "OLD-SKU");
  assert.deepEqual(v.allocations, [
    { code: "A", quantity: 2 },
    { code: "B", quantity: 3 },
  ]);
  assert.equal(rows.find((r) => r.variant === "Đỏ").quantity, 5);
});
test("selection rejects duplicate, malformed, empty and oversized batches", () => {
  const id = randomUUID();
  assert.deepEqual(operations.selectionIds([id]), [id]);
  for (const value of [
    [],
    [id, id],
    ["not-an-id"],
    null,
    Array.from({ length: 51 }, () => randomUUID()),
  ])
    assert.throws(() => operations.selectionIds(value));
});
test("bulk eligibility keeps bank prerequisites and current order states", () => {
  const o = {
    status: "new",
    payment_method: "cod",
    payment_status: "pending",
    inventory_status: "deducted",
  };
  assert.equal(operations.bulkBlock(o, "confirm"), null);
  assert.ok(
    operations.bulkBlock({ ...o, payment_method: "bank_transfer" }, "confirm"),
  );
  assert.ok(operations.bulkBlock(o, "pack"));
});
test("bulk processing has bounded concurrency, partial results and safe ambiguous failures", async () => {
  const rows = Array.from({ length: 12 }, () => ({
    id: randomUUID(),
    version: 0,
  }));
  let active = 0,
    peak = 0;
  const result = await runOrderBatch(rows, async (row) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 2));
    active--;
    const i = rows.indexOf(row);
    if (i === 1) return { error: { message: "BANK_PAYMENT_REQUIRED" } };
    if (i === 2) return { error: { message: "private provider response" } };
    if (i === 3) throw new Error("network failure with private data");
    return { error: null };
  });
  assert.ok(peak <= 4 && peak > 1);
  assert.equal(result.successful.length, 9);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.failed.length, 2);
  assert.ok(!JSON.stringify(result).includes("private"));
  assert.ok(!JSON.stringify(result).includes("provider"));
  await assert.rejects(
    () =>
      runOrderBatch(
        Array.from({ length: 51 }, () => ({ id: randomUUID(), version: 0 })),
        async () => ({ error: null }),
      ),
    /INVALID_BATCH/,
  );
});
const emailData = {
  code: "MM-TEST",
  customerName: '<script>alert("x")</script>',
  createdAt: "2026-12-05T01:00:00Z",
  total: 27000,
  paymentPaid: false,
  paymentMethod: "cod",
  reason: "Hủy theo yêu cầu",
  shipment: {
    carrier: "Viettel Post",
    trackingNumber: "VN-123",
    trackingUrl: "https://viettelpost.vn/tra-cuu",
    estimatedDeliveryAt: "2026-12-06T00:00:00Z",
  },
  items: [
    {
      name: "<img src=x onerror=alert(1)>",
      variant: "<b>Đỏ</b>",
      sku: "<test>",
      quantity: 2,
      unitPrice: 1000,
    },
  ],
};
test("all status emails escape customer snapshots, use Vietnamese subjects and plain text", () => {
  for (const [type, title] of Object.entries({
    confirmed: "Đơn hàng đã được xác nhận",
    shipping: "Đơn hàng đang được giao",
    delivered: "Đơn hàng đã giao thành công",
    cancelled: "Thông báo hủy đơn hàng",
  })) {
    const content = orderStatusEmail(type, emailData, "https://store.example");
    assert.equal(content.subject, `[VOLT Store] ${title}`);
    assert.ok(!content.html.includes("<script>"));
    assert.ok(!content.html.includes("<img src=x"));
    assert.ok(content.html.includes("&lt;script&gt;"));
    assert.ok(content.text.includes(emailData.customerName));
    assert.ok(content.html.includes("https://store.example/track-order"));
  }
  assert.ok(
    orderStatusEmail("delivered", emailData).text.includes(
      "chưa ghi nhận xác nhận thanh toán",
    ),
  );
  assert.ok(
    orderStatusEmail("delivered", {
      ...emailData,
      paymentPaid: true,
    }).text.includes("đã được xác nhận thanh toán"),
  );
  assert.ok(orderStatusEmail("shipping", emailData).html.includes("VN-123"));
  assert.ok(
    !orderStatusEmail("shipping", {
      ...emailData,
      shipment: { ...emailData.shipment, trackingUrl: "javascript:alert(1)" },
    }).html.includes("javascript:"),
  );
});
test("XLSX wire output has two sheets, numeric historical amounts, literal dangerous strings and frozen headers", async () => {
  const data = {
    pii: false,
    orders: [
      {
        code: "=SUM(1,2)",
        createdAt: "2026-12-04T17:30:00Z",
        name: "@NAME",
        phone: "+84901234567",
        email: null,
        address: null,
        subtotal: 2000,
        shippingFee: 25000,
        discount: 0,
        total: 27000,
        paymentMethod: "cod",
        paymentStatus: "pending",
        status: "new",
        shippingName: "Giao hàng",
        carrier: "Hãng",
        tracking: "-001",
        deliveredAt: null,
        items: [
          {
            sku: "=DANGEROUS()",
            name: "+FORMULA",
            variant: "-X",
            quantity: 2,
            price: 1000,
          },
        ],
      },
    ],
  };
  const archive = unzipSync(new Uint8Array(await createOrderWorkbook(data)));
  const workbook = strFromU8(archive["xl/workbook.xml"]);
  assert.ok(workbook.includes("Đơn hàng"));
  assert.ok(workbook.includes("Chi tiết sản phẩm"));
  const order = strFromU8(archive["xl/worksheets/sheet1.xml"]),
    items = strFromU8(archive["xl/worksheets/sheet2.xml"]);
  const strings = strFromU8(archive["xl/sharedStrings.xml"]);
  assert.ok(!order.includes("<f>"));
  assert.ok(!items.includes("<f>"));
  assert.ok(strings.includes("+84901234567"));
  assert.ok(strings.includes("=DANGEROUS()"));
  assert.ok(strings.includes("05/12/2026"));
  assert.ok(!strings.includes("Địa chỉ giao hàng"));
  assert.match(items, /<c[^>]*r="F2"[^>]*><v>1000<\/v>/);
  assert.match(items, /<v>2000<\/v>/);
  assert.ok(order.includes('state="frozen"'));
});

class DeliveryError extends Error {
  constructor(code, statusCode = null) {
    super(code);
    this.code = code;
    this.statusCode = statusCode;
  }
}
function workerFixture({ failure = null, completed = true } = {}) {
  const calls = [],
    sends = [];
  const job = {
    id: randomUUID(),
    email_type: "shipping",
    recipient: "fixture@example.invalid",
    template_payload: emailData,
    processing_token: randomUUID(),
  };
  const client = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "claim_order_email_jobs")
        return { data: [job], error: null };
      if (name === "prepare_order_email_job")
        return { data: args.p_content, error: null };
      if (name === "complete_order_email_job")
        return { data: completed, error: null };
      return { data: 0, error: null };
    },
  };
  const worker = loadServer(
    "src/lib/server/order-email-worker.ts",
    {
      "@/lib/supabase/server": { createPrivilegedSupabase: () => client },
      "@/lib/email/send-email": {
        EmailDeliveryError: DeliveryError,
        sendEmail: async (message, options) => {
          sends.push({ message, options });
          if (failure) throw failure;
          return { id: "provider-accepted" };
        },
      },
      "@/lib/email/templates/order-status": { orderStatusEmail },
      "node:timers/promises": { setTimeout: async () => {} },
    },
    {
      RESEND_API_KEY: "fake",
      RESEND_FROM_EMAIL: "VOLT Store <fixture@example.invalid>",
      MACHMO_SITE_ORIGIN: "https://store.example",
    },
  );
  return { worker, calls, sends, job };
}
test("email worker sends only persisted jobs with stable keys and distinguishes retryable/permanent failures", async () => {
  const ok = workerFixture();
  assert.deepEqual(await ok.worker.processOrderEmails(), {
    claimed: 1,
    sent: 1,
    failed: 0,
    unconfirmed: 0,
  });
  assert.equal(ok.sends[0].message.to, ok.job.recipient);
  assert.equal(ok.sends[0].message.idempotencyKey, `order-status/${ok.job.id}`);
  assert.deepEqual(ok.sends[0].options, {
    attempts: 1,
    useConfiguredReplyTo: false,
  });
  assert.equal(
    ok.calls.find((c) => c.name === "complete_order_email_job").args
      .p_provider_id,
    "provider-accepted",
  );
  for (const [error, retryable] of [
    [new DeliveryError("network_error"), true],
    [new DeliveryError("validation_error", 422), false],
    [new DeliveryError("rate_limit_exceeded", 429), true],
  ]) {
    const fixture = workerFixture({ failure: error });
    const summary = await fixture.worker.processOrderEmails();
    assert.equal(summary.failed, 1);
    assert.equal(
      fixture.calls.find((c) => c.name === "complete_order_email_job").args
        .p_retryable,
      retryable,
    );
  }
  assert.equal(
    (await workerFixture({ completed: false }).worker.processOrderEmails())
      .unconfirmed,
    1,
  );
  const messages = [];
  const transport = loadServer(
    "src/lib/email/send-email.ts",
    {
      resend: {
        Resend: class {
          emails = {
            send: async (payload) => {
              messages.push(payload);
              return { data: { id: "accepted" }, error: null };
            },
          };
        },
      },
    },
    {
      RESEND_API_KEY: "fake",
      RESEND_FROM_EMAIL: "VOLT Store <fixture@example.invalid>",
      RESEND_REPLY_TO: "new-config@example.invalid",
    },
  );
  await transport.sendEmail(
    {
      to: "fixture@example.invalid",
      subject: "Thông báo",
      html: "<p>Test</p>",
      text: "Test",
      idempotencyKey: "stable",
    },
    { attempts: 1, useConfiguredReplyTo: false },
  );
  assert.equal(
    messages[0].replyTo,
    undefined,
    "An initially absent reply-to stays absent after environment changes",
  );
  await transport.sendEmail({
    to: "fixture@example.invalid",
    subject: "Thông báo",
    html: "<p>Test</p>",
    text: "Test",
  });
  assert.equal(
    messages[1].replyTo,
    "new-config@example.invalid",
    "P0 transport keeps its existing configured reply-to behavior",
  );
});
test("scheduler rejects missing/wrong credentials and ignores request-controlled email recipients", async () => {
  let calls = 0;
  const { POST } = loadServer(
    "src/app/api/internal/order-emails/route.ts",
    {
      "@/lib/server/order-email-worker": {
        processOrderEmails: async () => {
          calls++;
          return { claimed: 0 };
        },
      },
      "@/lib/server/security": {
        privateHeaders: { "Cache-Control": "private, no-store" },
      },
    },
    { MACHMO_ORDER_EMAIL_CRON_SECRET: "x".repeat(40) },
  );
  for (const authorization of [undefined, "Bearer wrong"]) {
    const response = await POST(
      new Request("http://localhost/api/internal/order-emails", {
        method: "POST",
        headers: authorization ? { authorization } : {},
      }),
    );
    assert.equal(response.status, 401);
  }
  assert.equal(calls, 0);
  const response = await POST(
    new Request("http://localhost/api/internal/order-emails", {
      method: "POST",
      headers: { authorization: `Bearer ${"x".repeat(40)}` },
      body: JSON.stringify({ to: "attacker@example.invalid" }),
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
  assert.ok(response.headers.get("Cache-Control").includes("no-store"));
});
