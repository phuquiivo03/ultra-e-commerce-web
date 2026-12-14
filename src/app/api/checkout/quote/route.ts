import { NextResponse } from "next/server";
import {
  orderAccess,
  privateHeaders,
  publicError,
  readJson,
  rpcError,
} from "@/lib/server/security";
import { deploymentEnvironment } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

export async function POST(request: Request) {
  try {
    const { user, client } = await orderAccess(request, "checkout-quote");
    const body = await readJson(request);
    const { data, error } = await client.rpc("quote_checkout", {
      p_request: body as Json,
      ...(user ? { p_actor_user: user.id } : {}),
      p_allow_test: deploymentEnvironment() !== "production",
    });
    if (error) throw rpcError(error.message, error.code);
    return NextResponse.json({ quote: data }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
