import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseEnv, fixtureMode } from "@/lib/supabase/env";
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/storefront-filter" || pathname.startsWith("/storefront-filter/")) {
    return new NextResponse(null, { status: 404 });
  }
  const home = pathname === "/";
  const listing = /^\/products(?:\/[^/]+)?$/.test(pathname);
  const detail = /^\/products\/[^/]+\/[^/]+$/.test(pathname);
  if (home || listing || detail) {
    const filtered = home
      ? ["q", "category", "brand"].some((key) => searchParams.has(key))
      : listing && [...searchParams.keys()].some((key) => key !== "_rsc");
    const filterHeader = "x-storefront-filter";
    if (!filtered && !request.headers.has(filterHeader)) return NextResponse.next();
    const headers = new Headers(request.headers);
    headers.delete(filterHeader);
    if (filtered) headers.set(filterHeader, "1");
    return NextResponse.next({
      request: { headers },
      headers: filtered ? { "Cache-Control": "private, no-store" } : undefined,
    });
  }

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
