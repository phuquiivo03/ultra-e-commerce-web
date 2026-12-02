import "server-only";
import { forbidden, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { fixtureMode } from "@/lib/supabase/env";
import { loginPath } from "./navigation";
import type { Permission } from "./permissions";

export class AuthorizationError extends Error {
  constructor(public readonly status: 401 | 403) {
    super(status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN");
  }
}

// Deliberately uncached: actions and handlers must recheck the current identity
// and live assignments. No customer profile or metadata is an authorization input.
export async function requireAuthenticatedUser() {
  if (fixtureMode()) throw new AuthorizationError(401);
  const client = await createServerSupabase();
  const { data, error } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError" && (!error.status || error.status >= 500))
    throw new Error("Could not verify identity");
  if (!data.user) throw new AuthorizationError(401);
  return { user: data.user, client };
}

export async function hasPermission(permission: Permission): Promise<boolean> {
  try {
    const { client } = await requireAuthenticatedUser();
    const { data, error } = await client.rpc("has_permission", { p_permission: permission });
    if (error) throw new Error("Could not verify permissions");
    return data === true;
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) return false;
    throw error;
  }
}

export async function requirePermission(permission: Permission) {
  const context = await requireAuthenticatedUser();
  const { data, error } = await context.client.rpc("has_permission", { p_permission: permission });
  if (error) throw new Error("Could not verify permissions");
  if (data !== true) throw new AuthorizationError(403);
  return context;
}

export async function requireAdminAccess() {
  return requirePermission("admin.access");
}

// Page-only adapter. APIs/actions use the typed 401/403 errors above.
export async function requireAdminPage() {
  try {
    return await requireAdminAccess();
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.status === 401) redirect(loginPath("/admin"));
      forbidden();
    }
    throw error;
  }
}
