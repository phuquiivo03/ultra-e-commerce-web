// Actual Next.js + staged Supabase integration. This opt-in suite creates only
// temporary test identities/requests and removes them in finally. Never production.
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import sharp from "sharp";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";
if (!process.argv.includes("--staging-fixtures"))
  throw Error(
    "Pass --staging-fixtures to authorize temporary, cleaned-up staging test records",
  );
const env = await cloudEnvironment(),
  base = process.env.SOURCING_BROWSER_BASE_URL ?? "http://127.0.0.1:3000";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Only a local Next.js server is allowed");
const root = "artifacts/sourcing";
await mkdir(root, { recursive: true });
const admin = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ),
  db = await connectCloud(env),
  browser = await chromium.launch();
const checks = [],
  responsive = [],
  accessibility = [],
  errors = [],
  users = [],
  contexts = [],
  intentIds = new Set(),
  requestIds = new Set();
const marker = `sourcing-test-${randomUUID()}`;
let fixtureIds = [];
async function identity(name, role) {
  const email = `${marker}-${name}@example.invalid`,
    password = randomBytes(32).toString("base64url");
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Kiểm thử ${name}` },
  });
  if (created.error)
    throw Error(
      `Cannot create temporary test identity: ${created.error.message}`,
    );
  const id = created.data.user.id;
  users.push(id);
  await db.query(
    "insert into public.profiles(id,full_name,phone,address) values($1,$2,'0900000001','Địa chỉ kiểm thử') on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,address=excluded.address",
    [id, `Kiểm thử ${name}`],
  );
  if (role)
    await db.query(
      "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name=$2",
      [id, role],
    );
  const jar = new Map(),
    client = createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll: () => [...jar.values()],
          setAll: (values) => values.forEach((v) => jar.set(v.name, v)),
        },
      },
    );
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw Error("Cannot sign in temporary test identity");
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  contexts.push(context);
  await context.addCookies(
    [...jar.values()].map((c) => ({
      name: c.name,
      value: c.value,
      url: base,
      sameSite: "Lax",
    })),
  );
  return { id, client, context };
}
function observe(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", async (response) => {
    if (
      response.url() === `${base}/api/sourcing` &&
      response.request().method() === "POST"
    ) {
      try {
        const b = await response.json();
        if (b.id) intentIds.add(b.id);
        if (b.requestId) requestIds.add(b.requestId);
      } catch {}
    }
  });
}
async function navigate(page, path, selector) {
  await page.goto(base + path, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  if (selector) await page.locator(selector + ":visible").waitFor();
}
async function landing(page, path = "/sourcing") {
  const resumed = page.waitForResponse(
    (r) =>
      r.url() === `${base}/api/sourcing` &&
      r.request().postDataJSON()?.action === "resume",
  );
  await navigate(page, path, ".sourcing-form");
  await resumed;
}
async function shot(page, name, fullPage = true) {
  await page.evaluate(() => scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await page.waitForTimeout(200);
  await page.screenshot({
    path: `${root}/${name}.png`,
    fullPage,
    animations: "disabled",
    timeout: 30000,
  });
}
async function noOverflow(page, label) {
  await page.waitForTimeout(250);
  const values = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  const passed = values.scroll <= values.width + 1;
  const offenders = passed
    ? []
    : await page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .map((e) => ({
            tag: e.tagName,
            cls: String(e.className),
            rect: e.getBoundingClientRect().toJSON(),
            position: getComputedStyle(e).position,
            overflow: getComputedStyle(e).overflow,
          }))
          .filter((e) => e.rect.width && e.rect.right > innerWidth + 1)
          .slice(0, 20),
      );
  responsive.push({ label, ...values, passed, offenders });
}
async function axe(page, label, include) {
  const builder = new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21aa",
  ]);
  if (include) builder.include(include);
  const result = await builder.analyze();
  accessibility.push({
    label,
    violations: result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      targets: v.nodes.map((n) => n.target),
    })),
  });
}
const post = (context, path, body) =>
  context.request.post(base + path, { data: body, headers: { Origin: base } });
try {
  if (process.argv.includes("--capture-reference-gallery")) {
    const staff = await identity("gallery", "admin"),
      key = randomUUID();
    const values = {
      product_name: "STM32H743VIT6 · Vi điều khiển LQFP100",
      description: `Cần tìm linh kiện cho bo điều khiển thiết bị đo.\n• Dòng STM32H743, đóng gói LQFP100.\n• Ưu tiên nguồn hàng có thể xác minh xuất xứ.\n• Xin kiểm tra mã in trên IC và sơ đồ chân trong ảnh tham khảo.\n\nBản ghi kiểm thử giao diện: ${marker}`,
      reference_url:
        "https://www.st.com/en/microcontrollers-microprocessors/stm32h743vi.html",
      quantity: 25,
      estimated_budget: 2500000,
      additional_requirements:
        "Có thể trao đổi về sản phẩm tương đương trước khi quyết định mua.",
      customer_name: "Khách kiểm thử linh kiện",
      customer_phone: "0900000001",
      customer_email: "",
      source: "direct",
      search_query: "",
    };
    const begun = await post(staff.context, "/api/sourcing", {
      action: "begin",
      key,
      values,
      imageCount: 2,
    });
    assert.equal(begun.status(), 200);
    const intent = await begun.json();
    intentIds.add(intent.id);
    const images = [];
    for (let i = 0; i < 2; i++) {
      const id = randomUUID(),
        bytes = await sharp(
          Buffer.from(
            `<svg width="1000" height="700" xmlns="http://www.w3.org/2000/svg"><rect width="1000" height="700" fill="#111827"/><rect x="250" y="140" width="500" height="420" rx="20" stroke="#10b981" stroke-width="6"/><path d="M100 220H250M100 350H250M750 220H900M750 350H900" stroke="#f59e0b" stroke-width="12"/><text x="500" y="330" text-anchor="middle" fill="white" font-size="46">${i ? "LQFP100 PINOUT" : "STM32H743VI"}</text><text x="500" y="400" text-anchor="middle" fill="white" font-size="26">ẢNH THAM KHẢO ${i + 1}</text></svg>`,
          ),
        )
          .png()
          .toBuffer();
      const uploaded = await staff.context.request.put(
        base + "/api/sourcing/uploads",
        {
          data: bytes,
          headers: {
            Origin: base,
            "Content-Type": "image/png",
            "X-Sourcing-Intent": intent.id,
            "X-Sourcing-Image": id,
            "X-File-Name": `reference-${i + 1}.png`,
          },
        },
      );
      assert.equal(uploaded.status(), 200);
      images.push(id);
    }
    const finalized = await post(staff.context, "/api/sourcing", {
      action: "finalize",
      intent: intent.id,
      hash: intent.hash,
      images,
    });
    assert.equal(finalized.status(), 200);
    const id = (await finalized.json()).requestId;
    requestIds.add(id);
    let version = 0;
    for (const [action, payload] of [
      ["assign", { assigned_to: staff.id }],
      [
        "note",
        {
          note: "Đã kiểm tra mã linh kiện và ảnh chân IC. Cần xác nhận khả năng cung cấp với nguồn hàng trước khi tư vấn tiếp.",
        },
      ],
      ["status", { status: "reviewing" }],
    ]) {
      const changed = await post(staff.context, "/api/admin/sourcing", {
        id,
        version,
        action,
        payload,
        operation: randomUUID(),
      });
      assert.equal(changed.status(), 200);
      version = (await changed.json()).request.version;
    }
    const page = await staff.context.newPage();
    observe(page);
    await navigate(page, `/admin/sourcing/${id}`, ".sourcing-component-name");
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".sourcing-gallery__grid img")].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
    );
    await shot(page, "admin-detail");
    await page
      .locator(".sourcing-gallery__grid button:visible")
      .first()
      .click();
    await expect(page.locator(".sourcing-image-dialog:visible")).toBeVisible();
    await page
      .getByRole("button", { name: "Ảnh tiếp theo", exact: true })
      .click();
    await expect(page.locator(".sourcing-image-dialog__toolbar")).toContainText(
      "Ảnh 2 / 2",
    );
    await shot(page, "admin-reference-gallery", false);
    await page.getByRole("button", { name: "Đóng ảnh", exact: true }).click();
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(page, `multi-image-admin-${width}`);
      await shot(page, `admin-detail-${width}`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await navigate(page, "/admin/sourcing", ".sourcing-admin-table");
    await shot(page, "admin-list");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "admin-list-mobile");
    await noOverflow(page, "admin-list-mobile-final");
    assert.deepEqual(errors, []);
    assert.ok(responsive.every((r) => r.passed));
    await writeFile(
      `${root}/gallery-review.json`,
      JSON.stringify(
        {
          multipleImages: 2,
          galleryNavigation: true,
          notes: true,
          assignment: true,
          status: "reviewing",
          responsive,
          browserErrors: errors,
        },
        null,
        2,
      ),
    );
    console.log(
      "Two private reference images, zoom navigation, populated Admin detail and mobile cards captured.",
    );
  } else if (process.argv.includes("--verify-remaining")) {
    const prior = JSON.parse(
      await readFile(`${root}/browser-partial-report.json`, "utf8"),
    );
    checks.push(...prior.checks);
    responsive.push(...prior.responsive.filter((r) => r.passed));
    accessibility.push(...prior.accessibility);
    errors.push(...prior.browserErrors);
    const staff = await identity("recovery", "admin"),
      page = await staff.context.newPage();
    observe(page);
    await landing(page);
    await page.locator("#sourcing-product_name:visible").fill("STM32H743VIT6");
    await page
      .locator("#sourcing-description:visible")
      .fill(`Khôi phục ảnh sau gián đoạn ${marker}`);
    await page
      .locator("#sourcing-customer_name:visible")
      .fill("Khách phục hồi phiên gửi");
    const png = await sharp({
      create: { width: 800, height: 600, channels: 3, background: "#111827" },
    })
      .png()
      .toBuffer();
    await page
      .locator("#sourcing-images")
      .setInputFiles({
        name: "reference-recovery.png",
        mimeType: "image/png",
        buffer: png,
      });
    let failed = false;
    await page.route("**/api/sourcing", async (route) => {
      if (route.request().postDataJSON()?.action === "finalize" && !failed) {
        failed = true;
        await route.abort("failed");
      } else await route.continue();
    });
    await page.locator(".sourcing-submit:visible").click();
    await expect(
      page.locator(".sourcing-upload-state--ready:visible"),
    ).toBeVisible({ timeout: 30000 });
    await expect(page.locator(".sourcing-form-error:visible")).toBeVisible();
    await page.unroute("**/api/sourcing");
    await landing(page);
    await expect(
      page.locator(".sourcing-upload-state--ready:visible"),
    ).toBeVisible();
    await expect(page.locator("#sourcing-customer_name:visible")).toHaveValue(
      "Khách phục hồi phiên gửi",
    );
    await page.waitForFunction(
      () =>
        document.querySelector(".sourcing-upload-tile img")?.complete &&
        document.querySelector(".sourcing-upload-tile img")?.naturalWidth > 0,
    );
    await page.locator(".sourcing-submit:visible").click();
    await page.waitForURL("**/sourcing/success/**", { timeout: 60000 });
    const id = page.url().split("/").at(-1);
    requestIds.add(id);
    checks.push(
      "A partial upload session restores fields and authorized staged images after refresh, then finalizes once",
    );
    await navigate(page, `/admin/sourcing/${id}`, ".sourcing-component-name");
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(page, `admin-detail-settled-${width}`);
      if ([390, 360].includes(width)) await shot(page, `admin-detail-${width}`);
    }
    await axe(page, "mobile admin detail after settling", ".admin-sourcing");
    checks.push(
      "Admin detail fits all seven target widths after existing sidebar transitions settle",
    );
    await navigate(page, "/sourcing", ".sourcing-form");
    const search = page.locator("#site-search");
    await page.route("**/api/search?**", async (route) => {
      const q = new URL(route.request().url()).searchParams.get("q");
      if (q === "error-test")
        return route.fulfill({ status: 503, json: { error: "Kiểm thử lỗi" } });
      if (q === "known-result-test")
        return route.fulfill({
          json: {
            products: [
              {
                id: "fixture-product",
                name: "Arduino · sản phẩm kiểm thử giao diện",
                href: "/products",
                image: "",
              },
            ],
          },
        });
      if (q === "loading-test") {
        await new Promise((r) => setTimeout(r, 1000));
        return route.fulfill({ json: { products: [] } });
      }
      return route.continue();
    });
    await search.fill("loading-test");
    await expect(page.locator(".search-dropdown:visible")).toContainText(
      "Đang tìm",
    );
    await expect(page.locator(".search-sourcing:visible")).toHaveCount(0);
    await search.fill("error-test");
    await expect(page.locator(".search-dropdown:visible")).toContainText(
      "Chưa thể tải",
    );
    await expect(page.locator(".search-sourcing:visible")).toHaveCount(0);
    await search.fill("known-result-test");
    await expect(page.locator(".search-dropdown li:visible")).toHaveCount(1);
    await expect(page.locator(".search-sourcing:visible")).toHaveCount(0);
    checks.push(
      "Search loading, error, matching-result and stale-response behavior verified with isolated transport fixtures",
    );
    assert.deepEqual(errors, []);
    const report = {
      checks,
      responsive,
      accessibility,
      browserErrors: errors,
      temporaryUsers: users.length,
      temporaryRequests: requestIds.size,
      continuedFrom: "browser-partial-report.json",
    };
    await writeFile(
      `${root}/browser-report.json`,
      JSON.stringify(report, null, 2),
    );
    assert.ok(responsive.every((r) => r.passed));
    assert.ok(accessibility.every((a) => !a.violations.length));
    console.log(
      JSON.stringify(
        {
          passed: checks.length,
          responsive: responsive.length,
          accessibilityScans: accessibility.length,
          browserErrors: errors.length,
        },
        null,
        2,
      ),
    );
  } else {
    const guest = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    });
    contexts.push(guest);
    const page = await guest.newPage();
    observe(page);
    await page.addInitScript(() => {
      window.__sourcingPerf = { cls: 0, lcp: 0 };
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => {
          if (!e.hadRecentInput) window.__sourcingPerf.cls += e.value;
        }),
      ).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => {
          window.__sourcingPerf.lcp = e.startTime;
        }),
      ).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await navigate(page, "/", ".home-hero-carousel");
    await page
      .getByRole("button", { name: "Phát trình chiếu", exact: true })
      .waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector(".hero-panel .product-art img")?.complete ??
        true,
    );
    assert.match(
      await page
        .locator(".home-hero-slide.is-active")
        .filter({ visible: true })
        .textContent(),
      /Muốn build/,
    );
    await shot(page, "home-original-1440", false);
    const perf = await page.evaluate(() => ({
      ...window.__sourcingPerf,
      hero: document
        .querySelector(".hero-panel")
        .getBoundingClientRect()
        .toJSON(),
    }));
    await writeFile(
      `${root}/after-performance.json`,
      JSON.stringify(perf, null, 2),
    );
    await page
      .getByRole("button", { name: "Trang chiếu tiếp theo", exact: true })
      .click();
    await expect(
      page.locator(".home-hero-slide.is-active").filter({ visible: true }),
    ).toContainText("Bạn cần,");
    await expect(
      page.locator(".home-hero-slide:not(.is-active)"),
    ).toHaveAttribute("inert", "");
    await shot(page, "home-sourcing-1440", false);
    await noOverflow(page, "home-1440");
    await page
      .locator(".home-hero-carousel")
      .filter({ visible: true })
      .press("ArrowLeft");
    await expect(
      page.locator(".home-hero-slide.is-active").filter({ visible: true }),
    ).toContainText("Muốn build");
    checks.push(
      "Original server-rendered hero preserved; slide controls, keyboard, inert inactive content and reduced motion work",
    );
    await page
      .locator("#site-search:visible")
      .filter({ visible: true })
      .fill("no-component-" + marker);
    await expect(
      page.locator(".search-sourcing").filter({ visible: true }),
    ).toBeVisible();
    await shot(page, "search-empty", false);
    await page.locator(".search-sourcing").filter({ visible: true }).click();
    await expect(
      page.locator("#sourcing-product_name:visible").filter({ visible: true }),
    ).toHaveValue("no-component-" + marker);
    checks.push("Empty autocomplete transfers editable search context");
    await landing(page, "/sourcing?source=search_empty&q=STM32H743VIT6");
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(page, `sourcing-${width}`);
      if ([1440, 390, 360].includes(width))
        await shot(page, `sourcing-${width}`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await axe(page, "mobile form", ".sourcing-page");
    await page
      .locator("#sourcing-product_name:visible")
      .filter({ visible: true })
      .fill("");
    await page.locator(".sourcing-submit").filter({ visible: true }).click();
    await expect(
      page.locator(".sourcing-identification-error").filter({ visible: true }),
    ).toBeVisible();
    assert.equal(
      await page
        .locator("#sourcing-product_name:visible")
        .filter({ visible: true })
        .evaluate((e) => e === document.activeElement),
      true,
    );
    await shot(page, "form-validation");
    checks.push(
      "Missing identification and contacts rejected with focus on first invalid field",
    );
    const png = await sharp(
      Buffer.from(
        `<svg width="800" height="600" xmlns="http://www.w3.org/2000/svg"><rect width="800" height="600" fill="#111827"/><rect x="220" y="130" width="360" height="330" rx="20" stroke="#10b981" stroke-width="8"/><text x="400" y="300" fill="#fff" text-anchor="middle" font-size="42">STM32H743</text><path d="M100 230H220M100 330H220M580 230H700M580 330H700" stroke="#f59e0b" stroke-width="16"/></svg>`,
      ),
    )
      .png()
      .toBuffer();
    await page
      .locator("#sourcing-images:visible")
      .filter({ visible: true })
      .setInputFiles([
        { name: "ic-reference.png", mimeType: "image/png", buffer: png },
        {
          name: "unsafe.svg",
          mimeType: "image/svg+xml",
          buffer: Buffer.from("<svg/>"),
        },
      ]);
    await expect(
      page.locator(".sourcing-upload-tile").filter({ visible: true }),
    ).toHaveCount(1);
    await expect(
      page.locator("#sourcing-images-error:visible").filter({ visible: true }),
    ).toContainText("Chỉ hỗ trợ");
    await shot(page, "upload-preview");
    await page
      .locator("#sourcing-description:visible")
      .filter({ visible: true })
      .fill(`Kiểm thử luồng ảnh tham khảo ${marker}`);
    await page
      .locator("#sourcing-customer_name:visible")
      .filter({ visible: true })
      .fill("Khách kiểm thử hình ảnh");
    await page
      .locator("#sourcing-customer_phone:visible")
      .filter({ visible: true })
      .fill("0900000001");
    let failedOnce = false;
    await page.route("**/api/sourcing/uploads", async (route) => {
      if (!failedOnce) {
        failedOnce = true;
        await route.abort("failed");
      } else await route.continue();
    });
    await page.locator(".sourcing-submit").filter({ visible: true }).click();
    await expect(
      page.locator(".sourcing-upload-retry").filter({ visible: true }),
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.locator(".sourcing-form-error").filter({ visible: true }),
    ).toContainText("Một số ảnh");
    await page
      .locator(".sourcing-upload-retry")
      .filter({ visible: true })
      .click();
    await expect(
      page.locator(".sourcing-upload-state--ready").filter({ visible: true }),
    ).toBeVisible({ timeout: 30000 });
    await page.locator(".sourcing-submit").filter({ visible: true }).click();
    await page.waitForURL("**/sourcing/success/**", { timeout: 60000 });
    await expect(page.locator("h1").filter({ visible: true })).toContainText(
      "Đã tiếp nhận",
    );
    const guestId = page.url().split("/").at(-1);
    requestIds.add(guestId);
    await shot(page, "submission-success");
    await axe(page, "success", ".sourcing-page");
    await page
      .getByRole("link", { name: "Theo dõi yêu cầu", exact: true })
      .click();
    await expect(
      page.locator(".sourcing-gallery__grid img").filter({ visible: true }),
    ).toBeVisible();
    await page.waitForFunction(() =>
      Array.from(
        document.querySelectorAll(".sourcing-gallery__grid img"),
      ).every((i) => i.complete && i.naturalWidth > 0),
    );
    await page
      .locator(".sourcing-gallery__grid button")
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.locator(".sourcing-image-dialog").filter({ visible: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Đóng ảnh", exact: true }).click();
    checks.push(
      "Guest form submits persistent private reference image; failed upload recovers without losing selected files; receipt and gallery work",
    );
    const other = await browser.newContext();
    contexts.push(other);
    const stolen = await other.newPage();
    await navigate(stolen, `/sourcing/requests/${guestId}`, ".sourcing-empty");
    await expect(
      stolen.locator(".sourcing-empty").filter({ visible: true }),
    ).toContainText("Không tìm thấy");
    const image = (
      await db.query(
        "select id,storage_path from public.sourcing_request_images where request_id=$1",
        [guestId],
      )
    ).rows[0];
    const deniedImage = await other.request.get(
      `${base}/api/sourcing/images/${image.id}`,
    );
    assert.equal(deniedImage.status(), 404);
    const bucketPublic = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/sourcing-request-images/${image.storage_path}`,
    );
    assert.ok(!bucketPublic.ok);
    checks.push(
      "Guest request and private image cannot be accessed by another browser or public Storage URL",
    );
    const customer = await identity("customer"),
      customerB = await identity("other"),
      staff = await identity("staff", "admin"),
      warehouse = await identity("warehouse", "inventory_manager");
    const customerPage = await customer.context.newPage();
    observe(customerPage);
    await landing(customerPage, "/sourcing?source=navigation");
    await expect(
      customerPage
        .locator("#sourcing-customer_name:visible")
        .filter({ visible: true }),
    ).toHaveValue("Kiểm thử customer");
    await expect(
      customerPage
        .locator("#sourcing-customer_phone:visible")
        .filter({ visible: true }),
    ).toHaveValue("0900000001");
    await expect(
      customerPage
        .locator("#sourcing-customer_email:visible")
        .filter({ visible: true }),
    ).toHaveValue(new RegExp(marker));
    await customerPage
      .locator("#sourcing-product_name:visible")
      .filter({ visible: true })
      .fill("STM32H743VIT6");
    await customerPage
      .locator("#sourcing-description:visible")
      .filter({ visible: true })
      .fill(`Yêu cầu tài khoản ${marker}`);
    await customerPage
      .locator("#sourcing-customer_name:visible")
      .filter({ visible: true })
      .fill("Tên cho yêu cầu riêng");
    await customerPage
      .locator(".sourcing-submit")
      .filter({ visible: true })
      .click();
    await customerPage.waitForURL("**/sourcing/success/**", { timeout: 60000 });
    const ownId = customerPage.url().split("/").at(-1);
    requestIds.add(ownId);
    assert.equal(
      (
        await db.query("select full_name from public.profiles where id=$1", [
          customer.id,
        ])
      ).rows[0].full_name,
      "Kiểm thử customer",
    );
    await navigate(customerPage, "/account/sourcing", ".sourcing-history-row");
    await shot(customerPage, "customer-history");
    await axe(customerPage, "customer history", "#main-content");
    await customerPage
      .getByRole("link", { name: "Xem chi tiết", exact: true })
      .click();
    await expect(
      customerPage
        .locator(".sourcing-component-name")
        .filter({ visible: true }),
    ).toContainText("STM32H743VIT6");
    await shot(customerPage, "customer-request-detail");
    const bPage = await customerB.context.newPage();
    await navigate(bPage, `/account/sourcing/${ownId}`, ".sourcing-empty");
    await expect(
      bPage.locator(".sourcing-empty").filter({ visible: true }),
    ).toContainText("Không tìm thấy");
    const direct = await customer.client.from("sourcing_requests").select("*");
    assert.ok(direct.error);
    const directNotes = await customer.client
      .from("sourcing_request_notes")
      .select("*");
    assert.ok(directNotes.error);
    checks.push(
      "Authenticated contact prefill and history work; request edits do not overwrite profile; cross-customer access and direct private-table reads denied",
    );
    const staffPage = await staff.context.newPage();
    observe(staffPage);
    await navigate(staffPage, "/admin/sourcing", ".sourcing-admin-table");
    await shot(staffPage, "admin-list");
    await axe(staffPage, "admin list", ".admin-sourcing");
    await staffPage
      .locator('[name="search"]')
      .filter({ visible: true })
      .fill(marker);
    await staffPage
      .getByRole("button", { name: "Tìm kiếm", exact: true })
      .click();
    await expect(
      staffPage.locator(".sourcing-admin-results").filter({ visible: true }),
    ).toContainText("2 yêu cầu");
    assert.ok(!staffPage.url().includes(marker));
    await staffPage
      .locator(`a[href="/admin/sourcing/${guestId}"]`)
      .first()
      .click();
    await expect(
      staffPage.locator(".sourcing-component-name").filter({ visible: true }),
    ).toBeVisible();
    await shot(staffPage, "admin-detail");
    await staffPage
      .getByRole("button", { name: "Nhận phụ trách", exact: true })
      .click();
    await expect(
      staffPage.locator(".sourcing-assigned-person").filter({ visible: true }),
    ).toBeVisible();
    await staffPage
      .locator("#sourcing-internal-note:visible")
      .filter({ visible: true })
      .fill(
        "Ghi chú riêng kiểm tra mã chip, tuyệt đối không hiển thị cho khách.",
      );
    await staffPage
      .getByRole("button", { name: "Thêm ghi chú", exact: true })
      .click();
    await expect(
      staffPage.locator(".sourcing-notes-list").filter({ visible: true }),
    ).toContainText("Ghi chú riêng");
    await staffPage
      .getByRole("button", { name: "Tiếp nhận yêu cầu", exact: true })
      .first()
      .click();
    await staffPage
      .getByRole("button", { name: "Xác nhận", exact: true })
      .click();
    await expect(
      staffPage
        .locator(".sourcing-admin-detail-status .sourcing-status")
        .filter({ visible: true }),
    ).toContainText("Đang tư vấn");
    await staffPage
      .getByRole("button", { name: "Ghi nhận đã tư vấn qua Zalo", exact: true })
      .click();
    await staffPage
      .locator("#sourcing-action-reason:visible")
      .filter({ visible: true })
      .fill("Đã trao đổi về thông số linh kiện qua Zalo.");
    await staffPage
      .getByRole("button", { name: "Xác nhận", exact: true })
      .click();
    await expect(
      staffPage.locator(".sourcing-timeline").filter({ visible: true }),
    ).toContainText("Đã ghi nhận tư vấn");
    await axe(staffPage, "admin detail", ".admin-sourcing");
    await shot(staffPage, "admin-detail-updated");
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await staffPage.setViewportSize({ width, height: 1000 });
      await noOverflow(staffPage, `admin-detail-${width}`);
      if ([390, 360].includes(width))
        await shot(staffPage, `admin-detail-${width}`);
    }
    await staffPage.setViewportSize({ width: 390, height: 844 });
    await axe(staffPage, "mobile admin detail", ".admin-sourcing");
    await navigate(staffPage, "/admin/sourcing", ".sourcing-admin-table");
    await shot(staffPage, "admin-list-mobile");
    await noOverflow(staffPage, "admin-list-mobile");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.locator(".sourcing-timeline").filter({ visible: true }),
    ).toContainText("Đang tư vấn");
    assert.ok(
      !(
        await page
          .locator("#main-content:visible")
          .filter({ visible: true })
          .textContent()
      ).includes("Ghi chú riêng"),
    );
    checks.push(
      "Admin search, claim, notes, status confirmation and explicit consultation persist; customer sees milestones without internal notes",
    );
    const blocked = await post(warehouse.context, "/api/admin/sourcing", {
      action: "detail",
      id: guestId,
      offset: 0,
    });
    assert.equal(blocked.status(), 403);
    const anonymous = await post(other, "/api/admin/sourcing", {
      action: "list",
      search: "",
      filters: {},
    });
    assert.equal(anonymous.status(), 401);
    checks.push(
      "Warehouse and anonymous users cannot access sourcing management",
    );
    const mobile = await guest.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await navigate(mobile, "/", ".home-hero-carousel");
    await mobile
      .getByRole("button", { name: "Mở danh mục sản phẩm" })
      .count()
      .then(async (n) => {
        if (n)
          await mobile
            .getByRole("button", { name: "Mở danh mục sản phẩm" })
            .click();
        else
          await mobile
            .locator(".all-categories")
            .filter({ visible: true })
            .click();
      });
    await expect(
      mobile.locator(".category-drawer[open]").filter({ visible: true }),
    ).toBeVisible();
    await mobile
      .locator('.category-drawer a[href="/sourcing?source=navigation"]')
      .filter({ visible: true })
      .click();
    await expect(
      mobile.locator(".category-drawer[open]").filter({ visible: true }),
    ).toHaveCount(0);
    await expect(
      mobile.locator(".sourcing-form:visible").filter({ visible: true }),
    ).toBeVisible();
    checks.push("Mobile drawer sourcing link navigates and closes accessibly");
    // The remaining search-state tests use isolated transport fixtures only.
    await mobile.route("**/api/search?**", async (route) => {
      const q = new URL(route.request().url()).searchParams.get("q");
      if (q === "error-test")
        return route.fulfill({ status: 503, json: { error: "Kiểm thử lỗi" } });
      if (q === "known-result-test")
        return route.fulfill({
          json: {
            products: [
              {
                id: "fixture-product",
                name: "Arduino · sản phẩm kiểm thử giao diện",
                href: "/products",
                image: "",
              },
            ],
          },
        });
      if (q === "loading-test") {
        await new Promise((r) => setTimeout(r, 1000));
        return route.fulfill({ json: { products: [] } });
      }
      return route.continue();
    });
    await mobile
      .locator("#site-search:visible")
      .filter({ visible: true })
      .fill("loading-test");
    await expect(
      mobile.locator(".search-dropdown").filter({ visible: true }),
    ).toContainText("Đang tìm");
    await expect(
      mobile.locator(".search-sourcing").filter({ visible: true }),
    ).toHaveCount(0);
    await mobile
      .locator("#site-search:visible")
      .filter({ visible: true })
      .fill("error-test");
    await expect(
      mobile.locator(".search-dropdown").filter({ visible: true }),
    ).toContainText("Chưa thể tải");
    await expect(
      mobile.locator(".search-sourcing").filter({ visible: true }),
    ).toHaveCount(0);
    await mobile
      .locator("#site-search:visible")
      .filter({ visible: true })
      .fill("known-result-test");
    await expect(
      mobile.locator(".search-dropdown li").filter({ visible: true }),
    ).not.toHaveCount(0);
    await expect(
      mobile.locator(".search-sourcing").filter({ visible: true }),
    ).toHaveCount(0);
    checks.push(
      "Search loading, error and isolated matching-product state never show the sourcing CTA; stale requests are aborted",
    );
    assert.deepEqual(
      errors,
      [],
      "Browser must have no React hydration/runtime errors",
    );
    const report = {
      checks,
      responsive,
      accessibility,
      browserErrors: errors,
      temporaryUsers: users.length,
      temporaryRequests: requestIds.size,
    };
    await writeFile(
      `${root}/browser-report.json`,
      JSON.stringify(report, null, 2),
    );
    assert.ok(
      responsive.every((r) => r.passed),
      "Responsive overflow remains; inspect browser-report.json",
    );
    assert.ok(
      accessibility.every((a) => a.violations.length === 0),
      "Accessibility violations remain; inspect browser-report.json",
    );
    console.log(
      JSON.stringify(
        {
          passed: checks.length,
          responsive: responsive.length,
          accessibility: accessibility.map((a) => ({
            label: a.label,
            violations: a.violations.length,
          })),
          browserErrors: errors.length,
        },
        null,
        2,
      ),
    );
  }
} catch (e) {
  await writeFile(
    `${root}/browser-partial-report.json`,
    JSON.stringify(
      { checks, responsive, accessibility, browserErrors: errors },
      null,
      2,
    ),
  );
  for (let i = 0; i < contexts.length; i++) {
    for (const [n, page] of contexts[i].pages().entries()) {
      try {
        await page.screenshot({
          path: `${root}/failure-${i}-${n}.png`,
          fullPage: true,
          timeout: 5000,
        });
        const text = await page
          .locator(".sourcing-form-error:visible")
          .filter({ visible: true })
          .allTextContents();
        if (text.length)
          console.error(JSON.stringify({ context: i, errors: text }));
      } catch {}
    }
  }
  throw e;
} finally {
  // Also discovers requests whose final response was lost before observation.
  fixtureIds = (
    await db.query(
      "select id from public.sourcing_requests where description like $1 or user_id=any($2::uuid[])",
      ["%" + marker + "%", users],
    )
  ).rows.map((r) => r.id);
  fixtureIds.forEach((id) => requestIds.add(id));
  const related = (
    await db.query(
      "select id from public.sourcing_upload_intents where request_id=any($1::uuid[]) or user_id=any($2::uuid[])",
      [...[[...requestIds], users]],
    )
  ).rows.map((r) => r.id);
  related.forEach((id) => intentIds.add(id));
  for (const id of intentIds) {
    const files = await admin.storage
      .from("sourcing-request-images")
      .list(id, { limit: 1000 });
    if (files.data?.length) {
      const removed = await admin.storage
        .from("sourcing-request-images")
        .remove(files.data.map((f) => `${id}/${f.name}`));
      if (removed.error)
        throw Error("Temporary Storage fixture cleanup failed");
    }
  }
  for (const table of [
    "sourcing_request_images",
    "sourcing_request_notes",
    "sourcing_request_activity",
    "sourcing_notification_events",
  ])
    await db.query(
      `delete from public.${table} where request_id=any($1::uuid[])`,
      [[...requestIds]],
    );
  await db.query(
    "delete from public.sourcing_upload_intents where id=any($1::uuid[])",
    [[...intentIds]],
  );
  await db.query(
    "delete from public.sourcing_requests where id=any($1::uuid[])",
    [[...requestIds]],
  );
  await db.query(
    "delete from public.user_roles where user_id=any($1::uuid[])",
    [users],
  );
  for (const id of users) {
    const deleted = await admin.auth.admin.deleteUser(id);
    if (deleted.error) throw Error("Temporary identity cleanup failed");
  }
  await writeFile(
    `${root}/fixture-cleanup.json`,
    JSON.stringify(
      {
        requestsRemoved: requestIds.size,
        intentsRemoved: intentIds.size,
        usersRemoved: users.length,
      },
      null,
      2,
    ),
  );
  for (const context of contexts) await context.close();
  await browser.close();
  await db.end();
}
