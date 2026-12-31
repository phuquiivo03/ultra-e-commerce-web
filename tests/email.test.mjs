import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const nativeRequire = createRequire(import.meta.url);
const { orderConfirmationEmail } = loadLocalTypeScript(
  "src/lib/email/templates/order-confirmation.ts",
);

// Isolate server-only modules, environment, and external dependencies without
// contacting Resend or changing the credentials in the developer's environment.
function loadServerModule(
  path,
  dependencies = {},
  environment = {},
  logger = console,
) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const compiledModule = { exports: {} };
  const require = (name) =>
    name === "server-only" ? {} : (dependencies[name] ?? nativeRequire(name));
  new Script(
    `(function(require, module, exports, process, console) {${outputText}\n})`,
    { filename: path },
  ).runInThisContext()(
    require,
    compiledModule,
    compiledModule.exports,
    { env: environment },
    logger,
  );
  return compiledModule.exports;
}

const content = {
  subject: "Xác nhận",
  html: "<p>Đã nhận đơn.</p>",
  text: "Đã nhận đơn.",
};
const message = {
  ...content,
  to: "delivered@resend.dev",
  idempotencyKey: "order-confirmation/order-1",
};
const environment = {
  RESEND_API_KEY: "re_test_key",
  RESEND_FROM_EMAIL: "VOLT Store <orders@example.com>",
  NODE_ENV: "test",
};
const transport = (overrides = {}) =>
  loadServerModule(
    "src/lib/email/send-email.ts",
    {
      "node:timers/promises": { setTimeout: async () => {} },
    },
    { ...environment, ...overrides },
  );
const { EmailDeliveryError } = transport();

const order = {
  code: "MM-1234567890ABCDEF1234567890ABCDEF",
  createdAt: "2026-12-04T00:30:00Z",
  customerName: "Nguyễn An",
  phone: "0912345678",
  address: "12 Lê Lợi, TP. Hồ Chí Minh",
  paymentMethod: "cod",
  subtotal: 240000,
  discount: 10000,
  shippingFee: 25000,
  total: 255000,
  items: [
    {
      name: "ESP32",
      variant: "USB-C",
      sku: "MM-ESP32",
      quantity: 2,
      unitPrice: 120000,
    },
  ],
};

test("confirmation includes saved order details, VND totals and Vietnamese time in both formats", () => {
  const email = orderConfirmationEmail(order);
  assert.ok(email.subject.includes(order.code));
  for (const body of [email.html, email.text]) {
    for (const expected of [
      order.customerName,
      order.phone,
      order.address,
      "ESP32",
      "USB-C",
      "MM-ESP32",
      "255.000",
      "07:30",
      "COD",
    ])
      assert.ok(body.includes(expected), expected);
    assert.doesNotMatch(body, /đã thanh toán/i);
  }
  assert.match(email.text, /2 × 120\.000.*240\.000/);
  const bank = orderConfirmationEmail({
    ...order,
    paymentMethod: "bank_transfer",
  });
  assert.match(bank.text, /Đang chờ thanh toán hoặc shop xác nhận thanh toán/);
  assert.match(bank.text, /shop kiểm tra giao dịch thực nhận/);
});

test("customer and catalog strings cannot inject markup into email HTML", () => {
  const email = orderConfirmationEmail({
    ...order,
    customerName: '<img src=x onerror="alert(1)">',
    address: "A&B <script>unsafe</script>",
    items: [
      {
        ...order.items[0],
        name: "<b>product</b>",
        variant: "'quoted'",
        sku: '"quoted"',
      },
    ],
  });
  assert.doesNotMatch(email.html, /<img|<script>|<b>product/);
  for (const expected of [
    "&lt;img",
    "A&amp;B",
    "&lt;b&gt;product",
    "&#39;quoted&#39;",
    "&quot;quoted&quot;",
  ])
    assert.ok(email.html.includes(expected), expected);
  assert.ok(email.text.includes("A&B <script>unsafe</script>"));
});

test("transport uses the Resend SDK wire format and idempotency header", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return Response.json({ id: "email-1" });
  });
  const result = await transport({
    RESEND_REPLY_TO: "support@example.com",
  }).sendEmail(message);
  assert.deepEqual(result, { id: "email-1" });
  assert.equal(requests.length, 1);
  const { url, options } = requests[0];
  assert.equal(url, "https://api.resend.com/emails");
  const headers = new Headers(options.headers);
  assert.equal(headers.get("authorization"), "Bearer re_test_key");
  assert.equal(headers.get("idempotency-key"), message.idempotencyKey);
  assert.ok(options.signal instanceof AbortSignal);
  const payload = JSON.parse(options.body);
  assert.equal(payload.from, environment.RESEND_FROM_EMAIL);
  assert.equal(payload.reply_to, "support@example.com");
  assert.equal(payload.to, message.to);
  assert.equal(payload.html, content.html);
  assert.equal(payload.text, content.text);
  assert.equal(payload.idempotencyKey, undefined);
});

test("temporary provider and network failures retry the identical request safely", async (t) => {
  for (const failure of [429, 503, "network", "concurrent"]) {
    await t.test(String(failure), async (t) => {
      const requests = [];
      t.mock.method(globalThis, "fetch", async (_url, options) => {
        requests.push({
          body: options.body,
          key: new Headers(options.headers).get("idempotency-key"),
        });
        if (requests.length > 1) return Response.json({ id: "email-retried" });
        if (failure === "network") throw new TypeError("Network unavailable");
        return Response.json(
          {
            name:
              failure === "concurrent"
                ? "concurrent_idempotent_requests"
                : "rate_limit_exceeded",
            statusCode: failure === "concurrent" ? 409 : failure,
            message: "Temporary failure",
          },
          { status: failure === "concurrent" ? 409 : failure },
        );
      });
      assert.deepEqual(await transport().sendEmail(message), {
        id: "email-retried",
      });
      assert.equal(requests.length, 2);
      assert.deepEqual(requests[0], requests[1]);
    });
  }
});

test("permanent errors stop immediately and never expose provider messages", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        name: "validation_error",
        statusCode: 403,
        message: "Private recipient: customer@example.com",
      },
      { status: 403 },
    ),
  );
  await assert.rejects(transport().sendEmail(message), (error) => {
    assert.equal(error.code, "validation_error");
    assert.equal(error.statusCode, 403);
    assert.doesNotMatch(error.message, /customer@example.com/);
    return true;
  });
  assert.equal(fetch.mock.callCount(), 1);
});

test("retries are bounded and sends without a deduplication key are not retried", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Network unavailable");
  });
  await assert.rejects(transport().sendEmail(message));
  assert.equal(fetch.mock.callCount(), 3);
  await assert.rejects(
    transport().sendEmail({ ...message, idempotencyKey: undefined }),
  );
  assert.equal(fetch.mock.callCount(), 4);
});

test("missing configuration and multiple addresses disguised as one recipient cannot send", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected API call");
  });
  await assert.rejects(transport({ RESEND_API_KEY: "" }).sendEmail(message), {
    code: "missing_api_key",
  });
  await assert.rejects(
    transport({ RESEND_FROM_EMAIL: "", NODE_ENV: "production" }).sendEmail(
      message,
    ),
    { code: "missing_from_address" },
  );
  await assert.rejects(
    transport({ RESEND_FROM_EMAIL: "", MACHMO_ENV: "production" }).sendEmail(
      message,
    ),
    { code: "missing_from_address" },
  );
  for (const to of [
    "a@example.com,b@example.com",
    "Name <a@example.com>",
    "a@example.com\nBcc: b@example.com",
    "",
    [],
  ])
    await assert.rejects(transport().sendEmail({ ...message, to }), {
      code: "invalid_recipient",
    });
  assert.equal(fetch.mock.callCount(), 0);
});

test("development supports the sandbox sender and callers can override sender and reply address", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({ id: "email-dev" });
  });
  const { sendEmail } = transport({
    RESEND_FROM_EMAIL: "",
    NODE_ENV: "development",
  });
  await sendEmail(message);
  assert.equal(requests[0].from, "VOLT Store <onboarding@resend.dev>");
  await sendEmail({
    ...message,
    from: "Another <other@example.com>",
    replyTo: "replies@example.com",
  });
  assert.equal(requests[1].from, "Another <other@example.com>");
  assert.equal(requests[1].reply_to, "replies@example.com");
});

const savedOrder = {
  ...order,
  id: "order-1",
  items: order.items,
};

const acceptedRecipient = {
  name: order.customerName,
  phone: order.phone,
  address: "12 Lê Lợi",
  ward: "Phường Sài Gòn",
  city: "TP. Hồ Chí Minh",
  email: " customer@example.com ",
  total: 1,
  items: [{ name: "forged item", unitPrice: 1 }],
};

function orderNotification({
  send = async () => ({ id: "email-1" }),
  environment = {},
} = {}) {
  const deliveries = [],
    logs = [];
  const notificationModule = loadServerModule(
    "src/lib/server/order-email.ts",
    {
      "@/lib/email/send-email": {
        EmailDeliveryError,
        sendEmail: async (message) => {
          deliveries.push(message);
          return send(message);
        },
      },
      "@/lib/email/templates/order-confirmation": { orderConfirmationEmail },
      "@/lib/format": loadLocalTypeScript("src/lib/format.ts"),
    },
    environment,
    { error: (...args) => logs.push(args) },
  );
  return { ...notificationModule, deliveries, logs };
}

test("order notification uses accepted recipient and RPC snapshots, with a stable key on retries", async () => {
  const notification = orderNotification();
  await notification.sendOrderConfirmation(savedOrder, acceptedRecipient);
  await notification.sendOrderConfirmation(savedOrder, acceptedRecipient);
  assert.deepEqual(notification.deliveries[0], notification.deliveries[1]);
  assert.equal(notification.deliveries[0].to, "customer@example.com");
  assert.equal(
    notification.deliveries[0].idempotencyKey,
    "order-confirmation/order-1",
  );
  assert.ok(notification.deliveries[0].text.includes("255.000"));
  assert.ok(notification.deliveries[0].text.includes("ESP32"));
  assert.doesNotMatch(notification.deliveries[0].text, /forged item/);
  for (const body of [
    notification.deliveries[0].html,
    notification.deliveries[0].text,
  ]) {
    assert.ok(body.includes("***678"));
    assert.ok(body.includes("***, TP. Hồ Chí Minh"));
    assert.ok(!body.includes(acceptedRecipient.phone));
    assert.ok(!body.includes(acceptedRecipient.address));
    assert.ok(!body.includes(acceptedRecipient.ward));
  }
  assert.equal(notification.logs.length, 0);
});

test("order notifications display province names in both HTML and text without exposing the street or ward", async () => {
  for (const [city, name] of [["4", "Tỉnh Cao Bằng"], ["hcm", "Thành phố Hồ Chí Minh"], ["01", "Thành phố Hà Nội"]]) {
    const notification = orderNotification();
    await notification.sendOrderConfirmation(savedOrder, { ...acceptedRecipient, city });
    for (const body of [notification.deliveries[0].html, notification.deliveries[0].text]) {
      assert.ok(body.includes(`***, ${name}`));
      assert.ok(!body.includes(acceptedRecipient.address));
      assert.ok(!body.includes(acceptedRecipient.ward));
    }
  }
});

test("orders without email skip delivery", async () => {
  for (const email of [undefined, "", "   "]) {
    const notification = orderNotification();
    await notification.sendOrderConfirmation(savedOrder, {
      ...acceptedRecipient,
      email,
    });
    assert.equal(notification.deliveries.length, 0);
    assert.equal(notification.logs.length, 0);
  }
});

test("delivery failures are isolated and logs contain no customer data", async () => {
  const failures = [
    {
      send: async () => {
        throw new EmailDeliveryError("rate_limit_exceeded", 429);
      },
    },
    {
      send: async () => {
        throw new Error("customer@example.com, private address");
      },
    },
  ];
  for (const failure of failures) {
    const notification = orderNotification(failure);
    await assert.doesNotReject(
      notification.sendOrderConfirmation(savedOrder, acceptedRecipient),
    );
    assert.equal(notification.logs.length, 1);
    assert.equal(notification.logs[0][1].orderId, "order-1");
    assert.doesNotMatch(
      JSON.stringify(notification.logs),
      /customer@example.com|private|0912345678/,
    );
  }
});

test("checkout schedules email only after successful order creation and returns before sending", async () => {
  for (const rpcError of [
    null,
    { message: "INSUFFICIENT_STOCK" },
    { message: "IDEMPOTENCY_PAYLOAD_CHANGED" },
  ]) {
    const scheduled = [];
    const notification = orderNotification({
      environment: { BUSSINESS_EMAIL: " admin@example.com " },
      send: async (message) => {
        if (message.to === "customer@example.com") throw new Error("Delivery failed");
        return { id: "email-1" };
      },
    });
    let invalidations = 0;
    class RequestError extends Error {
      constructor(message, status = 400) {
        super(message);
        this.status = status;
      }
    }
    const { POST } = loadServerModule("src/app/api/checkout/route.ts", {
      "@/lib/delivery-address": loadLocalTypeScript("src/lib/delivery-address.ts"),
      "@/lib/catalog/cache": {
        invalidateCatalogInventory: () => invalidations++,
      },
      "next/server": {
        after: (callback) => scheduled.push(callback),
        NextResponse: { json: Response.json },
      },
      "@/lib/supabase/server": { deploymentEnvironment: () => "staging" },
      "@/lib/server/payment-config": {paymentPolicy: {bank_transfer: true}, paymentBankConfiguration: () => null},
      "@/lib/server/order-email": notification,
      "@/lib/server/security": {
        orderAccess: async () => ({
          guest: null,
          user: { id: "user-1" },
          client: {
            rpc: async () => ({ data: savedOrder, error: rpcError }),
          },
        }),
        readJson: async () => ({
          paymentMethod: "bank_transfer",
          idempotencyKey: "00000000-0000-4000-8000-000000000001",
          ...acceptedRecipient,
          city: "hcm",
        }),
        privateHeaders: { "Cache-Control": "private, no-store, max-age=0" },
        rpcError: () => new RequestError("Out of stock", 409),
        publicError: (error) => ({
          message: error.message,
          status: error.status ?? 500,
        }),
        RequestError,
      },
    });
    const response = await POST(
      new Request("http://localhost/api/checkout", { method: "POST" }),
    );
    assert.equal(response.status, rpcError ? 409 : 200);
    assert.equal(invalidations, rpcError ? 0 : 1);
    assert.equal(scheduled.length, rpcError ? 0 : 1);
    assert.equal(notification.deliveries.length, 0);
    if (!rpcError) {
      assert.deepEqual(await response.json(), {
        order: savedOrder,
        accessProof: null,
      });
      await scheduled[0]();
      assert.deepEqual(notification.deliveries.map(({ to }) => to), [
        "customer@example.com",
        "admin@example.com",
      ]);
      assert.equal(notification.logs.length, 1);
    }
  }
});

test("admin notifications work without a customer email and use a separate stable key", async () => {
  const notification = orderNotification({
    environment: { BUSSINESS_EMAIL: "admin@example.com" },
  });
  await notification.sendOrderConfirmation(savedOrder, { ...acceptedRecipient, email: undefined });
  await notification.sendNewOrderNotification(savedOrder);
  await notification.sendNewOrderNotification(savedOrder);
  assert.equal(notification.deliveries.length, 2);
  const [admin, retry] = notification.deliveries;
  assert.deepEqual(admin, retry);
  assert.equal(admin.to, "admin@example.com");
  assert.equal(admin.idempotencyKey, "new-order-notification/order-1");
  assert.ok(admin.subject.includes(savedOrder.code));
  assert.match(admin.text, /255\.000/);
  assert.ok(!admin.text.includes(acceptedRecipient.phone));

  const unconfigured = orderNotification();
  await unconfigured.sendNewOrderNotification(savedOrder);
  assert.equal(unconfigured.deliveries.length, 0);
});

const runtimePolicy = loadLocalTypeScript("src/lib/server/runtime-policy.ts");

function emailTestEndpoint({ environment = {}, send } = {}) {
  const deliveries = [];
  class RequestError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  }
  const route = loadServerModule(
    "src/app/api/email/test/route.ts",
    {
      "next/server": { NextResponse: { json: Response.json } },
      "@/lib/server/runtime-policy": runtimePolicy,
      "@/lib/server/security": {
        RequestError,
        readJson: (request) => request.json(),
        privateHeaders: { "Cache-Control": "private, no-store, max-age=0" },
      },
      "@/lib/email/send-email": {
        EmailDeliveryError,
        sendEmail: async (input) => {
          deliveries.push(input);
          return send ? send(input) : { id: "test-email-1" };
        },
      },
    },
    { NODE_ENV: "development", ...environment },
  );
  return { ...route, deliveries };
}

function emailTestRequest({
  url = "http://localhost:3000/api/email/test",
  origin = "http://localhost:3000",
  contentType = "application/json",
  body = { email: " delivered@resend.dev " },
} = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      ...(origin ? { Origin: origin } : {}),
      "Content-Type": contentType,
    },
    body: JSON.stringify(body),
  });
}

test("manual test endpoint sends through the shared transport with a fresh retry key", async () => {
  const route = emailTestEndpoint();
  const response = await route.POST(emailTestRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: "test-email-1" });
  assert.equal(
    response.headers.get("cache-control"),
    "private, no-store, max-age=0",
  );
  assert.equal(route.deliveries[0].to, "delivered@resend.dev");
  assert.match(route.deliveries[0].subject, /thử nghiệm/);
  assert.match(
    route.deliveries[0].idempotencyKey,
    /^test-email\/[a-f0-9-]{36}$/,
  );
  await route.POST(emailTestRequest());
  assert.notEqual(
    route.deliveries[0].idempotencyKey,
    route.deliveries[1].idempotencyKey,
  );
});

test("manual test endpoint rejects hosted and production runtimes before sending", async () => {
  for (const environment of [
    { NODE_ENV: "production" },
    { NODE_ENV: "test" },
    { VERCEL: "1" },
  ]) {
    const route = emailTestEndpoint({ environment });
    assert.equal((await route.POST(emailTestRequest())).status, 404);
    assert.equal(route.deliveries.length, 0);
  }
  const route = emailTestEndpoint();
  assert.equal(
    (
      await route.POST(
        emailTestRequest({
          url: "https://example.com/api/email/test",
          origin: "https://example.com",
        }),
      )
    ).status,
    404,
  );
  assert.equal(route.deliveries.length, 0);
});

test("manual test endpoint rejects cross-origin, missing origin and malformed input", async () => {
  for (const [input, status] of [
    [{ origin: "https://attacker.example" }, 403],
    [{ origin: "http://localhost:3001" }, 403],
    [{ origin: "" }, 403],
    [{ contentType: "text/plain" }, 415],
    [{ body: { email: ["delivered@resend.dev"] } }, 400],
  ]) {
    const route = emailTestEndpoint();
    assert.equal((await route.POST(emailTestRequest(input))).status, status);
    assert.equal(route.deliveries.length, 0);
  }
});

test("manual test endpoint reports actionable delivery errors without leaking private details", async () => {
  for (const [error, expectedStatus, expectedMessage] of [
    [new EmailDeliveryError("missing_api_key"), 502, /RESEND_API_KEY/],
    [
      new EmailDeliveryError("validation_error", 403),
      502,
      /onboarding@resend.dev/,
    ],
    [new EmailDeliveryError("invalid_recipient"), 400, /email hợp lệ/],
    [
      new Error("secret credential and private recipient"),
      502,
      /Vui lòng thử lại/,
    ],
  ]) {
    const route = emailTestEndpoint({
      send: async () => {
        throw error;
      },
    });
    const response = await route.POST(emailTestRequest());
    assert.equal(response.status, expectedStatus);
    const body = await response.json();
    assert.match(body.error, expectedMessage);
    assert.doesNotMatch(
      JSON.stringify(body),
      /secret credential|private recipient/,
    );
  }
});
