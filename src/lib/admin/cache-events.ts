"use client";

export type AdminCacheResource = "products" | "references" | "orders" | "sourcing" | "order-capabilities";

export function invalidateAdminCache(...resources: AdminCacheResource[]) {
  window.dispatchEvent(new CustomEvent("machmo:admin-cache-invalidate", { detail: { resources } }));
}

export function clearAdminCache() {
  window.dispatchEvent(new Event("machmo:admin-cache-clear"));
}

