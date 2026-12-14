import { NextResponse } from "next/server";
import {
  privateHeaders,
  publicError,
  rateLimit,
  rpcError,
} from "@/lib/server/security";
import {
  createPrivilegedSupabase,
  verifiedIdentity,
} from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    await rateLimit(request, "voucher-list", 60, 60);
    const user = await verifiedIdentity();
    const { data, error } = await createPrivilegedSupabase().rpc(
      "list_checkout_vouchers",
      user ? { p_actor_user: user.id } : {},
    );
    if (error) throw rpcError(error.message, error.code);
    return NextResponse.json({ vouchers: data }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
