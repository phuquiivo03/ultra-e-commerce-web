import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { loadLocalTypeScript } from "./load-typescript.mjs";
import { loadServer } from "./admin-orders/load-server.mjs";
const model = loadLocalTypeScript("src/lib/sourcing/model.ts");
const valid = {
  product_name: "STM32H743VIT6",
  quantity: 1,
  customer_name: "Khách kiểm thử",
  customer_phone: "+84 912 345 678",
  source: "search_empty",
  search_query: "STM32",
};
test("sourcing validates guest and profile values with shared Vietnamese phone normalization", () => {
  const r = model.validateSourcing(valid);
  assert.equal(r.ok, true);
  assert.equal(r.data.customer_phone, "0912345678");
  assert.equal(r.data.estimated_budget, null);
  assert.equal(r.data.source, "search_empty");
});
test("sourcing accepts description, HTTP(S) URL and image-only identification", () => {
  for (const alternative of [
    { description: "IC nguồn cho mạch đo" },
    { reference_url: "https://example.com/ic" },
  ])
    assert.equal(
      model.validateSourcing({ ...valid, product_name: "", ...alternative }).ok,
      true,
    );
  assert.equal(
    model.validateSourcing({ ...valid, product_name: "" }, 1).ok,
    true,
  );
  assert.equal(
    model.validateSourcing({ ...valid, product_name: "" }).ok,
    false,
  );
});
test("sourcing rejects invalid quantity, budget, contact and URL values", () => {
  for (const [key, values] of Object.entries({
    quantity: [0, -1, 1.5, 1e9, NaN],
    estimated_budget: [-1, Infinity, 0.5, 1e13],
    customer_phone: ["123", "+12025550123", "09000000"],
    customer_name: ["", "123", "A\u0000"],
    customer_email: ["not-email"],
    reference_url: [
      "javascript:alert(1)",
      "file:///etc/passwd",
      "https://u:p@example.com",
    ],
  })) {
    for (const value of values) {
      const r = model.validateSourcing({ ...valid, [key]: value });
      assert.equal(r.ok, false, `${key} rejected`);
      assert.ok(r.errors[key]);
    }
  }
});
test("sourcing enforces field, image and configurable quantity limits", () => {
  assert.equal(
    model.validateSourcing({ ...valid, description: "x".repeat(2001) }).ok,
    false,
  );
  assert.equal(model.validateSourcing(valid, 6).ok, false);
  assert.equal(
    model.validateSourcing({ ...valid, quantity: 11 }, 0, 10).ok,
    false,
  );
  assert.ok(model.fileError({ type: "image/svg+xml", size: 100 }));
  assert.ok(model.fileError({ type: "image/png", size: 5 * 1024 * 1024 + 1 }));
  assert.ok(model.fileError({ type: "image/png", size: 0 }));
  assert.equal(model.fileError({ type: "image/webp", size: 100 }), null);
});
test("source and URL context are bounded and never interpreted as HTML", () => {
  assert.deepEqual(model.sourcingContext("bad", ["q"]), {
    source: "direct",
    query: "",
  });
  assert.equal(
    model.sourcingContext("search_empty", "a".repeat(999)).query.length,
    160,
  );
  assert.equal(model.sourcingContext("direct", "\u0000STM32").query, "STM32");
});
test("status model requires reversal reasons and seals terminal states", () => {
  assert.ok(model.transitions.quoted.includes("sourcing"));
  for (const terminal of ["unavailable", "cancelled", "closed"])
    assert.deepEqual(model.transitions[terminal], []);
  assert.equal(model.reasonRequired("quoted", "sourcing"), true);
  assert.equal(model.reasonRequired("accepted", "sourcing"), true);
  assert.equal(model.reasonRequired("new", "cancelled"), true);
  assert.equal(model.reasonRequired("new", "reviewing"), false);
});
class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const processing = loadServer("src/lib/sourcing/image-processing.ts", {
  sharp: { default: sharp },
  "./model": model,
  "@/lib/server/security": { RequestError },
});
test("reference image processing detects MIME spoofing, SVG and corrupt content", async () => {
  const png = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await assert.rejects(processing.processSourcingImage(png, "image/jpeg"));
  await assert.rejects(
    processing.processSourcingImage(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/png",
    ),
  );
  await assert.rejects(
    processing.processSourcingImage(randomBytes(64), "image/webp"),
  );
  const output = await processing.processSourcingImage(png, "image/png");
  assert.equal((await sharp(output.bytes).metadata()).format, "webp");
  assert.equal(output.width, 20);
});
test("reference image processing strips EXIF metadata and bounds image dimensions", async () => {
  const bytes = await sharp({
    create: { width: 4200, height: 40, channels: 3, background: "white" },
  })
    .withMetadata()
    .jpeg()
    .toBuffer();
  const output = await processing.processSourcingImage(bytes, "image/jpeg");
  const meta = await sharp(output.bytes).metadata();
  assert.equal(output.width, 4000);
  assert.equal(meta.exif, undefined);
});
test("streamed upload body is bounded even without Content-Length", async () => {
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(3 * 1024 * 1024));
      c.enqueue(new Uint8Array(3 * 1024 * 1024));
      c.close();
    },
  });
  await assert.rejects(
    processing.readImageBytes(
      new Request("http://localhost", {
        method: "PUT",
        body: stream,
        duplex: "half",
      }),
    ),
    (e) => e.status === 413,
  );
});
