const base = "https://internal.invalid";
// Decode repeatedly to catch encoded protocol-relative paths, separators,
// control characters and auth/admin destinations before WHATWG normalization.
export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048) return "/";
  let decoded = value;
  for (let i = 0; i < 5; i++) {
    if (!decoded.startsWith("/") || decoded.startsWith("//") || /[\\\s\x00-\x1f\x7f]/.test(decoded.split(/[?#]/)[0])) return "/";
    try {
      const parsed = new URL(decoded, base);
      if (parsed.origin !== base || /^\/(?:auth|login|admin|api)(?:\/|$)/i.test(parsed.pathname)) return "/";
      const next = decodeURIComponent(decoded);
      if (next === decoded) return new URL(value, base).pathname + new URL(value, base).search + new URL(value, base).hash;
      decoded = next;
    } catch { return "/"; }
  }
  return "/";
}

export function loginPath(next: unknown = "/") {
  return `/login?${new URLSearchParams({ next: safeReturnPath(next) })}`;
}
export function onboardingPath(next: unknown = "/") {
  return `/auth/complete-profile?${new URLSearchParams({ next: safeReturnPath(next) })}`;
}
export function customerDestination(profileComplete: boolean, next: unknown) {
  return profileComplete ? safeReturnPath(next) : onboardingPath(next);
}
