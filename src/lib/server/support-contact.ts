import "server-only";

export function shopZaloUrl() {
  const value = process.env.ZALO_SUPPORT_URL?.trim() ?? "";
  return /^https:\/\/zalo\.me\/(?:g\/)?[A-Za-z0-9_-]{3,100}$/.test(value)
    ? value
    : null;
}
