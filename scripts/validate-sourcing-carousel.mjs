import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
const base = process.env.SOURCING_BROWSER_BASE_URL ?? "http://127.0.0.1:3000";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local Next.js server");
const browser = await chromium.launch(),
  checks = [];
try {
  const ctx = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "no-preference",
    }),
    page = await ctx.newPage();
  await page.clock.install();
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Tạm dừng trình chiếu", exact: true }),
  ).toBeEnabled();
  await page.clock.fastForward(7600);
  await expect(page.locator(".home-hero-slide.is-active")).toContainText(
    "Bạn cần,",
  );
  checks.push("Autoplay advances after 7.5 seconds");
  await page.locator(".home-hero-carousel").hover();
  await page.clock.fastForward(16000);
  await expect(page.locator(".home-hero-slide.is-active")).toContainText(
    "Bạn cần,",
  );
  checks.push("Hover pauses autoplay");
  await page.mouse.move(0, 0);
  await page.locator(".home-hero-slide.is-active a").focus();
  await page.clock.fastForward(16000);
  await expect(page.locator(".home-hero-slide.is-active")).toContainText(
    "Bạn cần,",
  );
  checks.push("Keyboard focus pauses autoplay");
  await page.locator("#site-search").focus();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(16000);
  await expect(page.locator(".home-hero-slide.is-active")).toContainText(
    "Bạn cần,",
  );
  checks.push("Hidden page pauses autoplay");
  await ctx.close();
  const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: "reduce",
    }),
    p = await mobile.newPage();
  await p.goto(base, { waitUntil: "domcontentloaded" });
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await expect(
    p.getByRole("button", { name: "Tạm dừng trình chiếu", exact: true }),
  ).toBeEnabled();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await expect(
    p.getByRole("button", { name: "Phát trình chiếu", exact: true }),
  ).toBeDisabled();
  const sizes = await p.evaluate(() => {
    const c = document.querySelector(".home-hero-carousel"),
      s = c.children[1];
    const total = c.offsetHeight;
    s.style.display = "none";
    const original = c.offsetHeight;
    s.style.display = "";
    return { total, original };
  });
  assert.equal(
    sizes.total,
    sizes.original,
    "Second slide must preserve the original mobile hero height",
  );
  const cdp = await mobile.newCDPSession(p),
    box = await p.locator(".home-hero-carousel").boundingBox();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 330, y: box.y + 50 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: 90, y: box.y + 50 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(p.locator(".home-hero-slide.is-active")).toContainText(
    "Bạn cần,",
  );
  await p.screenshot({
    path: "artifacts/sourcing/home-sourcing-mobile.png",
    fullPage: false,
  });
  checks.push("Mobile touch swipe, original height and reduced motion work");
  await writeFile(
    "artifacts/sourcing/carousel-tests.json",
    JSON.stringify({ checks, mobileHero: sizes }, null, 2),
  );
  console.log(JSON.stringify({ checks, mobileHero: sizes }, null, 2));
} finally {
  await browser.close();
}
