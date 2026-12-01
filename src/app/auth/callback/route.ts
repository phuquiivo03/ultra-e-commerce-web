import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { customerDestination, loginPath, safeReturnPath } from "@/lib/auth/navigation";
import { trustedSiteOrigin } from "@/lib/auth/origin";
import { isProfileComplete } from "@/lib/auth/profile";

export async function GET(request: Request) {
  const origin = trustedSiteOrigin();
  const url = new URL(request.url);
  const next = safeReturnPath(url.searchParams.get("next"));
  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  const failure = (reason: string) => go(`${loginPath(next)}&error=${reason}`);
  if (url.searchParams.has("error")) return failure(url.searchParams.get("error") === "access_denied" ? "cancelled" : "oauth");
  const codes = url.searchParams.getAll("code");
  if (codes.length !== 1 || !codes[0] || codes[0].length > 2048 || /\s/.test(codes[0])) return failure("callback");
  try {
    const client = await createServerSupabase();
    const { error } = await client.auth.exchangeCodeForSession(codes[0]);
    if (error) return failure("expired");
    const { data: { user }, error: identityError } = await client.auth.getUser();
    if (identityError || !user) return failure("session");
    const { data: profile, error: profileError } = await client.from("profiles")
      .select("full_name,phone,address").eq("id", user.id).maybeSingle();
    if (profileError) return failure("profile");
    return go(customerDestination(isProfileComplete(profile), next));
  } catch { return failure("unavailable"); }
}
