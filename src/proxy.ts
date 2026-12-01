import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseEnv, fixtureMode } from "@/lib/supabase/env";
export async function proxy(request: NextRequest) {
  if (fixtureMode()) return NextResponse.next();
  const { url, key } = publicSupabaseEnv();
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  // Claims are cryptographically verified; privileged routes also call getUser for fresh identity.
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|products/.*\\.(?:jpg|png|svg|webp)|.*\\.(?:css|js)$).*)",
  ],
};
