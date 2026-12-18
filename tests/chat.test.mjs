import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadServer } from "./admin-orders/load-server.mjs";
const require = createRequire(import.meta.url);
const contract = loadServer("src/lib/chat/contract.ts");
const blog = loadServer("src/lib/blog/model.ts", {
  "@/lib/articles/model": loadServer("src/lib/articles/model.ts"),
  "@/data/projects": loadServer("src/data/projects.ts"),
});
const discount = loadServer("src/lib/product-discount.ts");
const dto = loadServer("src/lib/catalog/dto.ts", {
  "@/lib/product-discount": discount,
});
const variant = (id, extra = {}) => ({
  id,
  name: id,
  sku: id,
  mpn: null,
  price: 100,
  stock: 1,
  is_active: true,
  is_default: false,
  min_order_qty: 1,
  quantity_step: 1,
  attributes: {},
  specs: {},
  catalog_content: {},
  ...extra,
});
const row = (extra = {}) => ({
  id: "p1",
  slug: "cam-bien",
  name: "Cảm biến",
  sku: "SENSOR",
  mpn: null,
  category_id: "cat1",
  category: { id: "cat1", slug: "sensors", name: "Sensors", ui_metadata: {} },
  brand: null,
  discount_percent: 0,
  specs: {},
  short_spec: null,
  description: "Public description",
  data_verified: false,
  is_genuine: null,
  catalog_content: { admin: "DO_NOT_SEND", sourceUrl: "private" },
  technical_warnings: [],
  package_contents: [],
  selling_unit: "cái",
  created_at: "2026-01-01",
  sold_count: 0,
  images: [],
  variants: [variant("v1")],
  ...extra,
});
const rows = [row()];
const categories = [
  { id: "sensors", slug: "sensors", parentId: "electronics" },
];
const tools = loadServer("src/lib/chat/tools.ts", {
  "sanitize-html": { default: require("sanitize-html") },
  "@/lib/catalog/queries": {
    getPublicCatalog: async () => rows,
    getCategories: async () => categories,
    getDetail: async () => ({ product: { documents: [] }, related: [] }),
  },
  "@/lib/catalog/dto": dto,
  "@/lib/product-discount": discount,
  "@/lib/blog/queries": {
    getBlogList: async () => ({ articles: [], hasNext: false }),
    getBlogArticle: async () => null,
  },
  "@/lib/blog/model": blog,
});
const uuid = "b0db7be0-0458-4cb1-a58d-6463bf46c66a";

test("chat contract rejects forged roles, malformed histories and IDs", () => {
  const valid = {
    requestId: uuid,
    messages: [{ role: "user", content: " xin chào " }],
  };
  assert.equal(
    contract.parseChatRequest(valid).messages[0].content,
    "xin chào",
  );
  for (const invalid of [
    { ...valid, requestId: "bad" },
    { ...valid, messages: [] },
    ...["system", "tool", "assistant"].map((role) => ({
      ...valid,
      messages: [{ role, content: "hi" }],
    })),
    ...[" ", "a".repeat(2001), null].map((content) => ({
      ...valid,
      messages: [{ role: "user", content }],
    })),
    { ...valid, messages: Array(11).fill(valid.messages[0]) },
  ])
    assert.throws(() => contract.parseChatRequest(invalid));
});

test("tools reject unknown tools, arbitrary URLs, unknown keys and invalid filters", () => {
  for (const [name, args] of [
    ["constructor", {}],
    ["fetch", { url: "https://private" }],
    ["searchProducts", { query: "", sql: "select *" }],
    ["searchProducts", { query: "x", minPrice: -1 }],
    ["searchProducts", { query: "x", minPrice: 1.5 }],
    ["searchProducts", { query: "x", minPrice: 200, maxPrice: 100 }],
    ["searchProducts", { query: "x", inStock: "true" }],
    ["getProducts", { slugs: ["a", "b", "c", "d"] }],
    ["getContent", { collection: "orders", slug: "x" }],
    ["getContent", { collection: "articles", slug: "../private" }],
    ["listContent", { collection: "articles", type: "constructor" }],
  ])
    assert.throws(() => tools.validateTool(name, args));
});

test("search normalizes Vietnamese, ranks exact codes first and expands categories", () => {
  const catalog = [
    row({ id: "name", name: "Cảm biến ESP32", variants: [variant("name")] }),
    row({ id: "code", sku: "ESP32" }),
  ];
  assert.equal(
    tools.searchRows(catalog, categories, { query: "esp32" })[0].row.id,
    "code",
  );
  assert.equal(
    tools.searchRows(catalog, categories, {
      query: "cam bien",
      categorySlug: "electronics",
    }).length,
    2,
  );
  assert.equal(
    tools.searchRows(catalog, categories, { query: "unknown" }).length,
    0,
  );
  assert.equal(
    tools.searchRows(catalog, categories, { query: "", categorySlug: "other" })
      .length,
    0,
  );
});

test("code, price and stock must match the same active variant; zero and discount work", () => {
  const catalog = [
    row({
      variants: [
        variant("CHEAP", { price: 0, stock: 0 }),
        variant("EXPENSIVE", { price: 200 }),
        variant("HIDDEN", { price: 1, is_active: false }),
      ],
    }),
  ];
  assert.equal(
    tools.searchRows(catalog, [], { query: "", maxPrice: 100, inStock: true })
      .length,
    0,
  );
  assert.equal(
    tools.searchRows(catalog, [], { query: "EXPENSIVE", maxPrice: 100 }).length,
    0,
  );
  assert.equal(tools.searchRows(catalog, [], { query: "HIDDEN" }).length, 0);
  assert.equal(
    tools.searchRows(catalog, [], {
      query: "CHEAP",
      minPrice: 0,
      maxPrice: 0,
      inStock: false,
    }).length,
    1,
  );
  assert.equal(
    tools.searchRows([row({ discount_percent: 50 })], [], {
      query: "",
      maxPrice: 50,
    }).length,
    1,
  );
});

test("DTOs omit metadata and keep full price range before truncating variants", async () => {
  const previous = rows[0];
  rows[0] = row({
    variants: Array.from({ length: 12 }, (_, index) =>
      variant(`v${index}`, { price: index * 100 }),
    ),
    specs: Object.fromEntries(
      Array.from({ length: 25 }, (_, i) => [`s${i}`, i]),
    ),
  });
  try {
    const sources = new Map();
    const {
      products: [product],
    } = await tools.executeTool("searchProducts", { query: "" }, sources);
    assert.equal(product.price, 0);
    assert.equal(product.priceMax, 1100);
    assert.equal(product.variants.length, 10);
    assert.equal(product.truncated, true);
    assert.equal(product.specifications.truncated, true);
    assert.equal(Object.keys(product.specifications.values).length, 20);
    assert.ok(!JSON.stringify(product).includes("DO_NOT_SEND"));
    assert.ok(!JSON.stringify(product).includes("catalog_content"));
    assert.equal(sources.get(product.id).href, "/products/sensors/cam-bien");
  } finally {
    rows[0] = previous;
  }
});

test("HTML is plain text and unpublished/missing content has no sources", async () => {
  assert.equal(
    tools.plainText(
      '<script>bad()</script><p>Hi &amp; bye</p><a href="javascript:bad">link</a>',
    ),
    "Hi & byelink",
  );
  const sources = new Map();
  assert.deepEqual(
    await tools.executeTool(
      "getContent",
      { collection: "articles", slug: "unpublished" },
      sources,
    ),
    { found: false },
  );
  assert.equal(sources.size, 0);
});

const sse = (chunks) =>
  new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks)
          controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
  );
test("SSE handles fragmented UTF-8/data and detects a broken final frame", async () => {
  const bytes = new TextEncoder().encode(
    'event: delta\r\ndata: {"text":"Việt"}\r\n\r\n',
  );
  const body = new ReadableStream({
    start(c) {
      for (const byte of bytes) c.enqueue(new Uint8Array([byte]));
      c.close();
    },
  });
  const events = [];
  for await (const frame of contract.readSse(body)) events.push(frame);
  assert.deepEqual(events, [{ event: "delta", data: '{"text":"Việt"}' }]);
  await assert.rejects(async () => {
    for await (const frame of contract.readSse(sse(["data: {"]).body))
      void frame;
  }, /Incomplete/);
});

function provider(stubs = {}) {
  return loadServer(
    "src/lib/chat/provider.ts",
    { "./contract": contract, "./tools": { ...tools, ...stubs } },
    { GEMINI_API_KEY: "test-key" },
  );
}
const modelFrame = (parts, reason = "STOP") =>
  `data: ${JSON.stringify({ candidates: [{ content: { role: "model", parts }, finishReason: reason }], usageMetadata: { totalTokenCount: 123 } })}\n\n`;
async function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}
const runArgs = (events, extra = {}) => ({
  messages: [{ role: "user", content: "Tìm cảm biến" }],
  model: "gemini-3.1-flash-lite",
  requestId: uuid,
  signal: new AbortController().signal,
  emit: (event, data) => events.push({ event, data }),
  ...extra,
});

test("Gemini loop preserves signatures, verifies source IDs and disables final-round tools", async () => {
  const requests = [];
  let generations = 0;
  const events = [];
  await withFetch(
    async (url, options) => {
      const body = JSON.parse(options.body);
      requests.push({ url, body, options });
      if (url.includes(":countTokens"))
        return Response.json({ totalTokens: 200 });
      generations++;
      if (generations <= 2)
        return sse([
          modelFrame([
            {
              functionCall: {
                name: "searchProducts",
                args: { query: "" },
                id: `c${generations}`,
              },
              thoughtSignature: "signature",
            },
          ]),
        ]);
      return sse([
        modelFrame([
          { text: "Có cảm biến [[product:p1]] và [[product:forged]]." },
        ]),
      ]);
    },
    async () => {
      await provider().runChat(runArgs(events));
    },
  );
  const final = requests
    .filter((r) => r.url.includes(":streamGenerateContent"))
    .at(-1);
  assert.equal(generations, 3);
  assert.equal(final.body.toolConfig.functionCallingConfig.mode, "NONE");
  assert.deepEqual(final.body.tools, []);
  assert.match(final.body.systemInstruction.parts[0].text, /công cụ đã tắt/);
  assert.equal(final.body.contents[1].parts[0].thoughtSignature, "signature");
  assert.equal(final.body.contents[2].parts[0].functionResponse.id, "c1");
  assert.equal(
    events.find((e) => e.event === "sources").data.sources.length,
    1,
  );
  assert.equal(events.at(-1).event, "done");
  assert.ok(
    requests.every((r) => r.options.headers["x-goog-api-key"] === "test-key"),
  );
});

test("unexpected calls after the tool budget finish with verified sources, without another execution", async () => {
  for (const finishReason of ["STOP", "UNEXPECTED_TOOL_CALL"]) {
    let generations = 0;
    let executions = 0;
    const events = [];
    await withFetch(
      async (url) => {
        if (url.includes(":countTokens"))
          return Response.json({ totalTokens: 200 });
        generations++;
        return sse([
          modelFrame(
            generations === 3 && finishReason === "UNEXPECTED_TOOL_CALL"
              ? []
              : [
                  {
                    functionCall: {
                      name: "searchProducts",
                      args: { query: "" },
                    },
                  },
                ],
            generations === 3 ? finishReason : "STOP",
          ),
        ]);
      },
      async () => {
        await provider({
          executeTool: async (name, args, sources) => {
            executions++;
            return tools.executeTool(name, args, sources);
          },
        }).runChat(runArgs(events));
      },
    );
    assert.equal(generations, 3);
    assert.equal(executions, 2);
    assert.equal(events.at(-1).event, "done");
    assert.equal(events.at(-1).data.status, "limited");
    assert.equal(
      events.find((event) => event.event === "sources").data.sources[0].id,
      "product:p1",
    );
    assert.match(
      events
        .filter((event) => event.event === "delta")
        .map((event) => event.data.text)
        .join(""),
      /chưa xác minh/,
    );
  }
});

test("parallel tool budget is checked before executing the group", async () => {
  let executions = 0;
  let generations = 0;
  const events = [];
  await withFetch(
    async (url) => {
      if (url.includes(":countTokens"))
        return Response.json({ totalTokens: 200 });
      generations++;
      return sse([
        generations === 1
          ? modelFrame(
              Array.from({ length: 4 }, () => ({
                functionCall: { name: "searchProducts", args: {} },
              })),
            )
          : modelFrame([{ text: "Chưa đủ dữ liệu." }]),
      ]);
    },
    async () => {
      await provider({
        executeTool: async () => {
          executions++;
        },
      }).runChat(runArgs(events));
    },
  );
  assert.equal(executions, 0);
  assert.equal(generations, 2);
  assert.equal(events.at(-1).data.status, "limited");
});

test("failed tools are reported as failures, not empty successful results", async () => {
  let generations = 0;
  let toolResult;
  await withFetch(
    async (url, options) => {
      if (url.includes(":countTokens"))
        return Response.json({ totalTokens: 200 });
      generations++;
      if (generations === 1)
        return sse([
          modelFrame([
            { functionCall: { name: "getProducts", args: { slugs: [] } } },
          ]),
        ]);
      toolResult = JSON.parse(options.body).contents.at(-1).parts[0]
        .functionResponse.response;
      return sse([modelFrame([{ text: "Chưa xác minh được dữ liệu." }])]);
    },
    async () => {
      await provider().runChat(runArgs([]));
    },
  );
  assert.ok(toolResult.error);
  assert.equal(toolResult.products, undefined);
});

test("input history trims oldest turns and provider errors never become success", async () => {
  let counts = 0;
  let sent;
  await withFetch(
    async (url, options) => {
      if (url.includes(":countTokens"))
        return Response.json({ totalTokens: ++counts === 1 ? 9000 : 100 });
      sent = JSON.parse(options.body);
      return new Response("private upstream error", { status: 503 });
    },
    async () => {
      await assert.rejects(
        provider().runChat(
          runArgs([], {
            messages: [
              { role: "user", content: "old" },
              { role: "assistant", content: "old answer" },
              { role: "user", content: "current" },
            ],
          }),
        ),
        /GEMINI_HTTP_503/,
      );
    },
  );
  assert.equal(sent.contents.length, 1);
  assert.equal(sent.contents[0].parts[0].text, "current");
});

test("aborted requests do not call the provider", async () => {
  const controller = new AbortController();
  controller.abort();
  await withFetch(
    () => {
      throw new Error("must not fetch");
    },
    async () => {
      await assert.rejects(
        provider().runChat(runArgs([], { signal: controller.signal })),
        { name: "AbortError" },
      );
    },
  );
});

test("SSE cancellation settles even when transport cleanup never completes", async () => {
  const controller = new AbortController();
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
      return new Promise(() => {});
    },
  });
  const iterator = contract.readSse(body, controller.signal);
  const pending = iterator.next();
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(cancelled, true);
});

test("malformed provider JSON is rejected without a successful terminal event", async () => {
  const events = [];
  await withFetch(
    async (url) =>
      url.includes(":countTokens")
        ? Response.json({ totalTokens: 100 })
        : sse(["data: {invalid}\n\n"]),
    async () => {
      await assert.rejects(provider().runChat(runArgs(events)), SyntaxError);
    },
  );
  assert.ok(!events.some((event) => event.event === "done"));
});

test("mid-stream Google overload keeps its status and never emits a completed answer", async () => {
  const events = [];
  await withFetch(
    async (url) =>
      url.includes(":countTokens")
        ? Response.json({ totalTokens: 100 })
        : sse([
            'data: {"candidates":[{"content":{"parts":[{"text":"Câu trả lời đang viết"}]}}]}\n\n',
            'data: {"error":{"code":503,"message":"private upstream body","status":"UNAVAILABLE"}}\n\n',
          ]),
    async () => {
      await assert.rejects(
        provider().runChat(runArgs(events)),
        /GEMINI_STREAM_503/,
      );
    },
  );
  assert.equal(
    events.find((event) => event.event === "delta").data.text,
    "Câu trả lời đang viết",
  );
  assert.ok(!events.some((event) => event.event === "done"));
  assert.ok(!JSON.stringify(events).includes("private upstream body"));
});

const security = loadServer("src/lib/server/security.ts", {
  "next/headers": {},
  "@/lib/auth/authorization": { AuthorizationError: class extends Error {} },
  "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
  "./runtime-policy": {
    isLocalStagingDevelopment: () => false,
    sameLoopbackOrigin: () => false,
  },
});

function routeHarness(options = {}) {
  const calls = [];
  const route = loadServer(
    "src/app/api/chat/route.ts",
    {
      "@/lib/chat/contract": {
        ...contract,
        chatLimits: {
          ...contract.chatLimits,
          timeoutMs: options.timeoutMs ?? 1000,
        },
      },
      "@/lib/chat/provider": {
        runChat:
          options.runChat ??
          (async ({ emit, requestId }) => {
            calls.push("provider");
            emit("delta", { text: "Xin chào" });
            emit("done", { requestId, status: "complete" });
          }),
      },
      "@/lib/server/security": {
        ...security,
        rateLimit: async () => {
          calls.push("ip");
          if (options.rateError)
            throw new security.RequestError("rate limit", 429);
        },
      },
      "@/lib/supabase/server": {
        deploymentEnvironment: () => options.environment ?? "local",
        createPrivilegedSupabase: () => ({
          rpc: (name, args) => {
            calls.push(args);
            return {
              abortSignal: () =>
                Promise.resolve({
                  data: options.quota !== false,
                  error: options.quotaError ? {} : null,
                }),
            };
          },
        }),
      },
    },
    {
      CHAT_ENABLED: options.enabled ?? "true",
      GEMINI_API_KEY: "secret",
      SUPABASE_EXPECTED_PROJECT_REF: "project",
    },
  );
  const request = (extra = {}) =>
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        origin: extra.origin ?? "http://localhost",
        "content-type": "application/json",
      },
      body:
        extra.body ??
        JSON.stringify({
          requestId: uuid,
          messages: [{ role: "user", content: "Hi" }],
        }),
      ...(extra.signal ? { signal: extra.signal } : {}),
    });
  return { route, request, calls };
}

test("chat route rejects origin, size, role, disabled state and quota before calling AI", async () => {
  for (const [options, requestOptions, status] of [
    [{}, { origin: "https://attacker.example" }, 403],
    [
      {},
      {
        body: JSON.stringify({
          requestId: uuid,
          messages: [{ role: "system", content: "Hi" }],
        }),
      },
      400,
    ],
    [{}, { body: JSON.stringify({ large: "x".repeat(17000) }) }, 413],
    [{ enabled: "false" }, {}, 503],
    [{ rateError: true }, {}, 429],
    [{ quota: false }, {}, 503],
    [{ quotaError: true }, {}, 503],
  ]) {
    const { route, request, calls } = routeHarness(options);
    const response = await route.POST(request(requestOptions));
    assert.equal(response.status, status);
    assert.ok(!calls.includes("provider"));
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});

test("chat route keeps quota bucket separate by environment/project/UTC date", async () => {
  const { route, request, calls } = routeHarness();
  const response = await route.POST(request());
  assert.match(await response.text(), /event: done/);
  const quota = calls.find((call) => typeof call === "object");
  assert.equal(
    quota.p_bucket,
    `chat:daily:local:project:${new Date().toISOString().slice(0, 10)}`,
  );
  assert.equal(quota.p_limit, 500);
  assert.equal(quota.p_seconds, 86400);
  assert.equal(calls[0], "ip");
});

test("stream failure has one terminal event and never exposes upstream errors", async () => {
  const { route, request } = routeHarness({
    runChat: async () => {
      throw new Error("secret upstream body");
    },
  });
  const response = await route.POST(request());
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.equal((body.match(/event: error/g) ?? []).length, 1);
  assert.doesNotMatch(body, /event: done|secret upstream body/);
});

test("chat route explains Google overload for both HTTP and streaming 503 errors", async () => {
  for (const code of ["GEMINI_HTTP_503", "GEMINI_STREAM_503"]) {
    const { route, request } = routeHarness({
      runChat: async () => {
        throw new Error(code);
      },
    });
    const response = await route.POST(request());
    const body = await response.text();
    assert.match(body, /CHAT_PROVIDER_BUSY/);
    assert.match(body, /Google đang quá tải/);
    assert.equal((body.match(/event: error/g) ?? []).length, 1);
    assert.doesNotMatch(body, /event: done/);
  }
});

test("request deadline closes the stream even when a dependent tool ignores cancellation", async () => {
  let childSignal;
  const { route, request } = routeHarness({
    timeoutMs: 10,
    runChat: async ({ signal }) => {
      childSignal = signal;
      return new Promise(() => {});
    },
  });
  const response = await route.POST(request());
  const body = await response.text();
  assert.match(body, /CHAT_TIMEOUT/);
  assert.equal(childSignal.aborted, true);
  assert.equal((body.match(/event: error/g) ?? []).length, 1);
});

test("client disconnect aborts the provider and does not close a cancelled stream twice", async () => {
  let childSignal;
  const { route, request } = routeHarness({
    runChat: async ({ signal }) => {
      childSignal = signal;
      return new Promise(() => {});
    },
  });
  const response = await route.POST(request());
  await response.body.cancel();
  assert.equal(childSignal.aborted, true);
});
