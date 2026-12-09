import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { startFixture, fixtureEnv, cookie, origin, appPort } from "./admin-performance-fixture.mjs";

const phase = process.argv[2] ?? "before";
const samples = Number(process.env.ADMIN_BENCHMARK_SAMPLES ?? 10);
const directory = "artifacts/admin-performance";
await mkdir(directory, { recursive: true });
const { server: fixture, calls } = await startFixture();
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], { env: { ...process.env, ...fixtureEnv }, stdio: ["ignore", "pipe", "pipe"] });
let logs = "";
app.stdout.on("data", (v) => { logs += v; }); app.stderr.on("data", (v) => { logs += v; });
let browser;
const routes = [
  ["products", "Sản phẩm", ".admin-table tbody tr"],
  ["categories", "Danh mục", ".admin-reference-item"],
  ["brands", "Thương hiệu", ".admin-reference-item"],
  ["spec-definitions", "Thông số kỹ thuật", ".admin-empty-state"],
  ["orders", "Đơn hàng", ".oms-table tbody tr"],
  ["sourcing", "Yêu cầu tìm linh kiện", ".sourcing-admin-table tbody tr"],
];
const measurements = [];
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(`${origin}/admin/access-denied`)).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch();
  for (let i = 0; i < samples; i++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([cookie]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__loadingMs = 0;
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        if (document.querySelector('[data-admin-loading], .oms-skeleton-row, .oms-skeleton')) window.__loadingMs += now - last;
        last = now;
      }, 10);
    });
    const measure = async (scenario, route, action) => {
      const network = [], upstreamStart = calls.length;
      const listener = (req) => network.push({ url: req.url(), method: req.method(), body: req.postData(), type: req.resourceType(), started: Date.now() });
      page.on("request", listener);
      const loadingBefore = await page.evaluate(() => window.__loadingMs ?? 0).catch(() => 0);
      const start = performance.now();
      await action();
      await page.waitForURL(`${origin}/admin/${route[0]}*`);
      await expect(page.locator(route[2]).first()).toBeVisible();
      // Two frames ensure the destination content was painted, not just URL changed.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const usableMs = performance.now() - start;
      await page.waitForTimeout(120);
      page.off("request", listener);
      const details = await page.evaluate(() => ({ resources: performance.getEntriesByType("resource").map((r) => ({ name: r.name, transferSize: r.transferSize, duration: r.duration })), heap: performance.memory?.usedJSHeapSize ?? null, loadingMs: window.__loadingMs ?? 0 }));
      const api = network.filter((r) => r.url.includes("/api/admin/"));
      const rsc = network.filter((r) => r.url.includes("_rsc="));
      const keys = api.map((r) => r.method + r.url + r.body);
      console.log(`${phase} ${i} ${scenario} ${route[0]} ${usableMs.toFixed(1)}ms`);
      measurements.push({ sample: i, scenario, route: route[0], usableMs, apiRequests: api.length, rscRequests: rsc.length, upstreamRequests: calls.length - upstreamStart, duplicateRequests: keys.length - new Set(keys).size, transferBytes: network.reduce((sum, r) => sum + (details.resources.findLast((entry) => entry.name === r.url)?.transferSize ?? 0), 0), loadingMs: Math.max(0, details.loadingMs - loadingBefore), heapBytes: details.heap, network });
      await writeFile(`${directory}/${phase}-partial.json`, JSON.stringify({ phase, measurements }, null, 2) + "\n");
    };
    await measure("cold-load", routes[0], () => page.goto(`${origin}/admin/products`));
    const referenceLink = page.locator('.admin-nav a[href="/admin/categories"]');
    const prefetchStart = calls.length;
    const prefetchNetwork = [];
    const capturePrefetch = (req) => prefetchNetwork.push({ url: req.url(), method: req.method(), type: req.resourceType() });
    page.on("request", capturePrefetch);
    await referenceLink.hover();
    await page.waitForTimeout(350);
    page.off("request", capturePrefetch);
    const prefetchRecord = { sample: i, scenario: "prefetch-cost", route: "categories", upstreamRequests: calls.length - prefetchStart, network: prefetchNetwork };
    measurements.push(prefetchRecord);
    await writeFile(`${directory}/${phase}-partial.json`, JSON.stringify({ phase, measurements }, null, 2) + "\n");
    await measure("prefetched-navigation", routes[1], () => referenceLink.click());
    for (const route of routes.slice(2)) await measure("first-navigation", route, () => page.locator(`.admin-nav a[href="/admin/${route[0]}"]`).click());
    for (const route of routes) await measure("warm-navigation", route, () => page.locator(`.admin-nav a[href="/admin/${route[0]}"]`).click());
    // Prefetch accounting starts before hover, including requests for the intent itself.
    if (errors.length) throw Error(errors.join("\n"));
    await context.close();
  }
  const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
  const summary = Object.fromEntries([...new Set(measurements.map((r) => r.scenario).filter((name) => name !== "prefetch-cost"))].map((scenario) => {
    const rows = measurements.filter((r) => r.scenario === scenario);
    return [scenario, { n: rows.length, p50: percentile(rows.map((r) => r.usableMs), .5), p95: percentile(rows.map((r) => r.usableMs), .95), apiRequests: rows.reduce((s, r) => s + r.apiRequests, 0), rscRequests: rows.reduce((s, r) => s + r.rscRequests, 0), upstreamRequests: rows.reduce((s, r) => s + r.upstreamRequests, 0) }];
  }));
  await writeFile(`${directory}/${phase}.json`, JSON.stringify({ phase, buildMode: "production", browser: browser.version(), samples, dataset: { products: 24, orders: 24, sourcing: 24, categories: 1, brands: 1, specs: 0 }, upstreamDelayMs: 80, auth: "synthetic session against loopback transport; actual authorization code", summary, measurements }, null, 2) + "\n");
  console.log(JSON.stringify({ summary, prefetchCost: measurements.filter((r) => r.scenario === "prefetch-cost").map(({ sample, upstreamRequests, network }) => ({ sample, upstreamRequests, browserRequests: network.length })) }, null, 2));
} finally {
  await browser?.close(); app.kill("SIGTERM"); fixture.closeAllConnections(); await new Promise((resolve) => fixture.close(resolve));
  await writeFile(`${directory}/${phase}-server.log`, logs);
}
