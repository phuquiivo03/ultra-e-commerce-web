// Pure policy helpers. The calling server still validates the Supabase project
// and all authorization rules; this only distinguishes a loopback dev runtime.
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLoopbackOrigin(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      loopbackHosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export function sameLoopbackOrigin(a: string, b: string): boolean {
  if (!isLoopbackOrigin(a) || !isLoopbackOrigin(b)) return false;
  const first = new URL(a);
  const second = new URL(b);
  return first.protocol === second.protocol && first.port === second.port;
}

export function isLocalStagingDevelopment(
  environment: Readonly<Record<string, string | undefined>>,
): boolean {
  const origin = environment.MACHMO_SITE_ORIGIN;
  return (
    environment.NODE_ENV === "development" &&
    environment.VERCEL !== "1" &&
    ["dev", "staging"].includes(environment.MACHMO_ENV ?? "") &&
    environment.MACHMO_LOCAL_DEVELOPMENT === "true" &&
    isLoopbackOrigin(origin) &&
    new URL(origin!).protocol === "http:"
  );
}
