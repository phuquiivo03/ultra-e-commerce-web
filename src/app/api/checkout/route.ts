import { NextResponse } from "next/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  orderAccess,
  readJson,
  orderProof,
  digest,
  privateHeaders,
  publicError,
  rpcError,
  RequestError,
} from "@/lib/server/security";
import { deploymentEnvironment } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    const { guest, user, client } = await orderAccess(request, "checkout");
    const body = await readJson(request);
    if (!guest && !user)
      throw new RequestError(
        "Phiên khách đã hết hạn. Hãy tải lại trang thanh toán.",
        401,
      );
    if (
      typeof body.idempotencyKey !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(body.idempotencyKey)
    )
      throw new RequestError("Mã phiên không hợp lệ.");
    const proof =
      !user && guest ? orderProof(guest.session, body.idempotencyKey) : null;
    // Identity and test permission come exclusively from verified server context.
    const { data, error } = await client.rpc("create_order", {
      p_request: body as Json,
      p_actor_user: (user?.id ?? null) as unknown as string,
      p_guest_session_hash: (guest?.hash ?? null) as unknown as string,
      p_guest_proof_hash: (proof ? digest(proof) : null) as unknown as string,
      p_allow_test: deploymentEnvironment() !== "production",
    });
    if (error) throw rpcError(error.message);
    return NextResponse.json(
      { order: data, accessProof: proof },
      { headers: privateHeaders },
    );
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
