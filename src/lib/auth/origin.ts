import "server-only";

export function trustedSiteOrigin() {
  // Reuse the existing server-only, explicitly configured storefront origin.
  const value = process.env.MACHMO_SITE_ORIGIN;
  if (!value) throw new Error("MACHMO_SITE_ORIGIN is required for OAuth");
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && local)))
    throw new Error("Invalid configured application origin");
  return url.origin;
}
