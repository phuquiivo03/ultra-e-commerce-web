import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { loadLocalTypeScript } from "./load-typescript.mjs";
import { loadServer } from "./admin-orders/load-server.mjs";
const payment = loadLocalTypeScript("src/lib/payments/vietqr.ts");
const deliveryAddress = loadLocalTypeScript("src/lib/delivery-address.ts");
const bank = {
  bankBin: "970418",
  bankName: "BIDV",
  accountNumber: "7110428482",
  accountName: "TEST ACCOUNT ONLY",
  zaloUrl: "https://zalo.me/test-fixture",
};
const reference = "MM1234567890ABCDEF1234";
const environment = {
  PAYMENT_BANK_BIN: bank.bankBin,
  PAYMENT_BANK_NAME: bank.bankName,
  PAYMENT_BANK_ACCOUNT_NUMBER: bank.accountNumber,
  PAYMENT_BANK_ACCOUNT_NAME: bank.accountName,
  ZALO_SUPPORT_URL: bank.zaloUrl,
};
const config = (env = environment) =>
  loadServer(
    "src/lib/server/payment-config.ts",
    {
      "@/lib/payments/vietqr": payment,
      "./support-contact": loadServer("src/lib/server/support-contact.ts", {}, env),
    },
    env,
  );

test("checkout reports a missing RPC as temporarily unavailable without exposing database details", async (t) => {
  const security = loadServer("src/lib/server/security.ts", {
    "next/headers": {},
    "@/lib/auth/authorization": { AuthorizationError: class extends Error {} },
    "@/lib/supabase/server": {},
    "./runtime-policy": {},
  });
  const databaseMessage =
    "Could not find public.create_order(p_payment_config, private_parameters) in the schema cache";
  const scheduled = [];
  const logs = [];
  t.mock.method(console, "error", (...args) => logs.push(args));
  let paymentMethod = "bank_transfer";
  let rpcCalls = 0;
  const { POST } = loadServer("src/app/api/checkout/route.ts", {
    "@/lib/catalog/cache": { invalidateCatalogInventory() {} },
    "@/lib/delivery-address": deliveryAddress,
    "next/server": {
      NextResponse: { json: Response.json },
      after: (callback) => scheduled.push(callback),
    },
    "@/lib/supabase/server": { deploymentEnvironment: () => "staging" },
    "@/lib/server/payment-config": config(),
    "@/lib/server/order-email": { sendOrderConfirmation: async () => {} },
    "@/lib/server/security": {
      ...security,
      orderAccess: async () => ({
        user: { id: "owner" },
        guest: null,
        client: {
          rpc: async () => {
            rpcCalls += 1;
            return { data: null, error: { code: "PGRST202", message: databaseMessage } };
          },
        },
      }),
      readJson: async () => ({
        idempotencyKey: "00000000-0000-4000-8000-000000000001",
        paymentMethod,
        city: "hcm",
      }),
    },
  });
  const response = await POST(new Request("http://localhost/api/checkout"));
  assert.equal(response.status, 503);
  assert.match(response.headers.get("Cache-Control"), /private, no-store/);
  const body = await response.json();
  assert.match(body.error, /Hệ thống đặt hàng đang được cập nhật/);
  assert.doesNotMatch(JSON.stringify(body), /create_order|private_parameters|schema cache/);
  assert.equal(scheduled.length, 0);
  assert.equal(logs.length, 1);
  assert.deepEqual(logs[0][1], { code: "PGRST202" });
  paymentMethod = "cod";
  const rejected = await POST(new Request("http://localhost/api/checkout"));
  assert.equal(rejected.status, 400);
  assert.equal(rpcCalls, 1);
  assert.equal(scheduled.length, 0);
  assert.equal(security.rpcError("INSUFFICIENT_STOCK", "P0001").status, 409);
  assert.match(security.rpcError("INSUFFICIENT_STOCK").message, /tồn kho/);
});

test("payment config exposes only availability, requires official Zalo and registered account name, and disables VNPay", () => {
  assert.equal(config().paymentPolicy.vnpay, false);
  assert.equal(config().paymentPolicy.online, false);
  assert.deepEqual(config().checkoutPaymentConfiguration().paymentMethods, [
    "bank_transfer",
  ]);
  const groupUrl = "https://zalo.me/g/2ifzjzuwrf2ckcfbmpzp";
  const groupConfig = config({ ...environment, ZALO_SUPPORT_URL: groupUrl });
  assert.deepEqual(groupConfig.checkoutPaymentConfiguration().paymentMethods, [
    "bank_transfer",
  ]);
  assert.equal(groupConfig.paymentBankConfiguration().zaloUrl, groupUrl);
  assert.equal(payment.validPaymentBank({ ...bank, zaloUrl: groupUrl }), true);
  assert.doesNotThrow(() =>
    payment.vietQrUrl({ ...bank, zaloUrl: groupUrl }, 27000, reference),
  );
  for (const key of Object.keys(environment)) {
    const missing = config({ ...environment, [key]: "" });
    assert.equal(missing.paymentBankConfiguration(), null);
    assert.deepEqual(missing.checkoutPaymentConfiguration().paymentMethods, []);
  }
  for (const url of [
    "http://zalo.me/test",
    "https://zalo.me.evil.example/test",
    "https://evil.example/zalo.me/test",
    "https://zalo.me/test?redirect=evil",
    "https://zalo.me@evil.example/test",
    "javascript:alert(1)",
    "//zalo.me/g/test",
    "https://zalo.me/g/",
    "https://zalo.me/g/ab",
    "https://zalo.me/g/test/extra",
    "https://zalo.me/g/test?redirect=evil",
    "https://zalo.me/g/test#fragment",
    "https://zalo.me.evil.example/g/test",
  ]) {
    assert.equal(payment.validPaymentBank({ ...bank, zaloUrl: url }), false);
    assert.equal(
      config({
        ...environment,
        ZALO_SUPPORT_URL: url,
      }).paymentBankConfiguration(),
      null,
    );
  }
  const safe = config({
    ...environment,
    SUPABASE_SERVICE_ROLE_KEY: "private-secret",
  });
  assert.ok(
    !JSON.stringify(safe.checkoutPaymentConfiguration()).includes(
      "private-secret",
    ),
  );
});
test("QR URL encodes exact persisted total and full payment reference without customer details or truncation", () => {
  const url = payment.vietQrUrl(bank, 27000, reference);
  assert.equal(url.origin, "https://img.vietqr.io");
  assert.equal(url.pathname, "/image/970418-7110428482-compact2.svg");
  assert.equal(url.searchParams.get("amount"), "27000");
  assert.equal(url.searchParams.get("addInfo"), reference);
  assert.equal(url.searchParams.get("accountName"), bank.accountName);
  assert.deepEqual(
    [...url.searchParams.keys()],
    ["amount", "addInfo", "accountName"],
  );
  for (const ref of [
    "MM-1234567890ABCDEF1234567890ABCDEF",
    reference + "X",
    "../evil",
    "",
  ])
    assert.throws(() => payment.vietQrUrl(bank, 27000, ref));
  for (const amount of [NaN, -1, 0, 1.5, Infinity, 1e15])
    assert.throws(() => payment.vietQrUrl(bank, amount, reference));
});
test("SVG provider images rasterize to downloadable PNG; invalid, unsafe and oversized responses fail safely", async () => {
  const { paymentQrImage } = loadServer("src/lib/server/vietqr-image.ts", {
    "@/lib/payments/vietqr": payment,
    sharp: { default: sharp },
  });
  const original = globalThis.fetch;
  const png = await sharp({
    create: { width: 540, height: 640, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  try {
    let options, requested;
    globalThis.fetch = async (url, opts) => {
      requested = url;
      options = opts;
      return new Response(png, { headers: { "Content-Type": "image/png" } });
    };
    const result = await paymentQrImage(bank, 27000, reference);
    assert.equal((await sharp(result).metadata()).format, "png");
    assert.equal(requested.hostname, "img.vietqr.io");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="640"><image width="540" height="640" href="data:image/png;base64,${png.toString("base64")}"/></svg>`;
    globalThis.fetch = async () =>
      new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
    assert.equal(
      (await sharp(await paymentQrImage(bank, 27000, reference)).metadata())
        .format,
      "png",
    );
    for (const response of [
      new Response("unavailable", { status: 503 }),
      new Response("<html>error</html>", {
        headers: { "Content-Type": "text/html" },
      }),
      new Response("not an image", {
        headers: { "Content-Type": "image/png" },
      }),
      new Response(
        '<svg xmlns="http://www.w3.org/2000/svg"><image href="http://169.254.169.254/"/></svg>',
        { headers: { "Content-Type": "image/svg+xml" } },
      ),
      new Response(png, {
        headers: {
          "Content-Type": "image/png",
          "Content-Length": String(2 * 1024 * 1024),
        },
      }),
      new Response(new Uint8Array(1024 * 1024 + 1), {
        headers: { "Content-Type": "image/png" },
      }),
    ]) {
      globalThis.fetch = async () => response;
      await assert.rejects(() => paymentQrImage(bank, 27000, reference));
    }
    // Provider sample downloaded from the public documentation example, when available locally.
    if (process.env.MACHMO_VERIFY_PROVIDER_SAMPLE) {
      globalThis.fetch = async () =>
        new Response(readFileSync(process.env.MACHMO_VERIFY_PROVIDER_SAMPLE), {
          headers: { "Content-Type": "image/svg+xml" },
        });
      assert.equal(
        (await sharp(await paymentQrImage(bank, 27000, reference)).metadata())
          .width,
        540,
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
test("QR download uses authorized stored order values and ignores arbitrary URLs, totals and receiving accounts", async () => {
  class RequestError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  }
  const order = {
    code: "MM-" + "A".repeat(32),
    paymentMethod: "bank_transfer",
    status: "new",
    paymentStatus: "pending",
    paymentReference: reference,
    paymentBank: bank,
    total: 27000,
  };
  let stored = order,
    calls = 0;
  const { POST } = loadServer("src/app/api/orders/payment/qr/route.ts", {
    "next/server": { NextResponse: { json: Response.json } },
    "@/lib/payments/vietqr": payment,
    "@/lib/server/security": {
      orderAccess: async () => ({
        user: null,
        guest: { hash: "secure-session" },
        client: {
          rpc: async (name, args) => {
            assert.equal(name, "get_order");
            assert.equal(args.p_session_hash, "secure-session");
            return { data: stored, error: null };
          },
        },
      }),
      readJson: async () => ({
        code: order.code,
        url: "http://169.254.169.254/",
        total: 1,
        accountNumber: "evil",
      }),
      digest: (x) => x,
      privateHeaders: { "Cache-Control": "private, no-store, max-age=0" },
      RequestError,
      publicError: (e) => ({ message: e.message, status: e.status ?? 500 }),
      rpcError: () => new Error("rpc failure"),
    },
    "@/lib/server/vietqr-image": {
      paymentQrImage: async (b, total, ref) => {
        calls++;
        assert.deepEqual(b, bank);
        assert.equal(total, 27000);
        assert.equal(ref, reference);
        return Buffer.from("png");
      },
    },
  });
  const response = await POST(
    new Request("http://localhost/api/orders/payment/qr"),
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control"), /no-store/);
  assert.match(
    response.headers.get("Content-Disposition"),
    /attachment;.*\.png/,
  );
  assert.equal(calls, 1);
  stored = null;
  assert.equal((await POST(new Request("http://localhost"))).status, 404);
  assert.equal(calls, 1);
  for (const changes of [
    { paymentStatus: "paid" },
    { status: "cancelled" },
    { paymentBank: null },
    { paymentReference: null },
  ]) {
    stored = { ...order, ...changes };
    assert.equal((await POST(new Request("http://localhost"))).status, 409);
    assert.equal(calls, 1);
  }
});
test("new checkout rejects all disabled online payment initialization server-side before the order RPC", async () => {
  class RequestError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  }
  let method = "vnpay",
    calls = 0;
  const { POST } = loadServer("src/app/api/checkout/route.ts", {
    "@/lib/catalog/cache": { invalidateCatalogInventory() {} },
    "@/lib/delivery-address": deliveryAddress,
    "next/server": { after: () => {}, NextResponse: { json: Response.json } },
    "@/lib/server/payment-config": config(),
    "@/lib/supabase/server": { deploymentEnvironment: () => "production" },
    "@/lib/server/order-email": { sendOrderConfirmation: async () => {} },
    "@/lib/server/security": {
      orderAccess: async () => ({
        user: { id: "owner" },
        guest: null,
        client: {
          rpc: async (name, args) => {
            calls++;
            assert.deepEqual(args.p_payment_config, bank);
            assert.equal(args.p_request.city, "56");
            assert.equal(args.p_request.cityName, "Tỉnh Khánh Hòa");
            return { data: { id: "stored-order" }, error: null };
          },
        },
      }),
      readJson: async () => ({
        idempotencyKey: "00000000-0000-4000-8000-000000000001",
        paymentMethod: method,
        city: "56",
        cityName: "Client-supplied name",
        payment_config: { accountNumber: "evil" },
      }),
      RequestError,
      publicError: (e) => ({ status: e.status ?? 500, message: e.message }),
      privateHeaders: {},
      rpcError: () => new Error("rpc error"),
    },
  });
  for (const disabled of ["vnpay", "online", "store"]) {
    method = disabled;
    assert.equal((await POST(new Request("http://localhost"))).status, 400);
    assert.equal(calls, 0);
  }
  method = "bank_transfer";
  assert.equal((await POST(new Request("http://localhost"))).status, 200);
  assert.equal(calls, 1);
});
