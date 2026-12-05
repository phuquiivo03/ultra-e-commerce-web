// Manual development invocation or a system-cron entry. No recipients/payloads
// are accepted; the authenticated server endpoint reads persisted jobs only.
const secret = process.env.MACHMO_ORDER_EMAIL_CRON_SECRET;
const origin = process.env.MACHMO_SITE_ORIGIN;
if (!secret || secret.length < 32 || !origin)
  throw Error(
    "Configure MACHMO_SITE_ORIGIN and a 32+ character MACHMO_ORDER_EMAIL_CRON_SECRET",
  );
const url = new URL(origin);
if (
  url.protocol !== "https:" &&
  !(
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  )
)
  throw Error("HTTPS or loopback development origin required");
if (
  url.username ||
  url.password ||
  url.pathname !== "/" ||
  url.search ||
  url.hash
)
  throw Error("Expected the application's exact origin");
const response = await fetch(new URL("/api/internal/order-emails", url), {
  method: "POST",
  headers: { Authorization: `Bearer ${secret}` },
  signal: AbortSignal.timeout(55000),
  redirect: "error",
});
if (!response.ok) throw Error(`Email worker returned HTTP ${response.status}`);
const result = await response.json();
console.log(
  JSON.stringify({
    claimed: result.claimed,
    sent: result.sent,
    failed: result.failed,
    unconfirmed: result.unconfirmed,
  }),
);
