import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { fixtureMode } from "@/lib/supabase/env";
import { isProfileComplete } from "./profile";
import { loginPath, onboardingPath } from "./navigation";

export const getCustomer = cache(async () => {
  if (fixtureMode()) return null;
  const client = await createServerSupabase();
  const { data, error } = await client.auth.getUser();
  if (!data.user) {
    if (error && error.name !== "AuthSessionMissingError" && (!error.status || error.status >= 500))
      throw new Error("Không thể xác nhận phiên đăng nhập. Vui lòng thử lại.");
    return null;
  }
  const { data: profile, error: profileError } = await client.from("profiles")
    .select("id,full_name,phone,address,created_at,province_code,ward_code").eq("id", data.user.id).maybeSingle();
  if (profileError) throw new Error("Không thể tải hồ sơ. Vui lòng thử lại.");
  return { user: data.user, profile, complete: isProfileComplete(profile) };
});

export async function requireCustomer(next: string, completed = true) {
  const customer = await getCustomer();
  if (!customer) redirect(loginPath(next));
  if (completed && !customer.complete) redirect(onboardingPath(next));
  return customer;
}

export function customerDisplay(customer: NonNullable<Awaited<ReturnType<typeof getCustomer>>>) {
  const metadataName = customer.user.user_metadata.full_name ?? customer.user.user_metadata.name;
  const profileName = typeof customer.profile?.full_name === "string" ? customer.profile.full_name.trim() : "";
  const googleName = typeof metadataName === "string" ? metadataName.trim().slice(0, 120) : "";
  const name = profileName || googleName || "Khách hàng";
  const raw = customer.user.user_metadata.avatar_url ?? customer.user.user_metadata.picture;
  let avatar: string | null = null;
  if (typeof raw === "string") {
    try { const url = new URL(raw); if (url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com")) avatar = url.href; } catch {}
  }
  return { name, avatar, email: customer.user.email ?? "", complete: customer.complete };
}
