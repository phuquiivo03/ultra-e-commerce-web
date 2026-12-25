import { invalidateCatalogInventory } from "@/lib/catalog/cache";
import "server-only";
import { NextResponse } from "next/server";
import {
  orderAccess,
  readJson,
  digest,
  privateHeaders,
  publicError,
  rpcError,
  RequestError,
} from "./security";
export async function orderRoute(request: Request, cancel = false, report = false) {
  try {
    const { user, guest, client } = await orderAccess(
      request,
      report ? "order-payment-report" : cancel ? "order-cancel" : "order-lookup",
    );
    const body = await readJson(request, 2048);
    if (typeof body.code !== "string" || !/^MM-[A-F0-9]{32}$/.test(body.code))
      throw new RequestError(
        "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
        404,
      );
    const proof =
      typeof body.proof === "string" && /^[A-Za-z0-9_-]{43}$/.test(body.proof)
        ? digest(body.proof)
        : null;
    const orderAccessArgs = {
      p_code: body.code,
      p_actor_user: (user?.id ?? null) as unknown as string,
      p_session_hash: (guest?.hash ?? null) as unknown as string,
      p_proof_hash: proof as unknown as string,
    };
    const { data, error } = await client.rpc(
      report ? "report_bank_transfer" : cancel ? "cancel_order" : "get_order",
      orderAccessArgs,
    );
    if (error) throw rpcError(error.message);
    if (!data)
      throw new RequestError(
        "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
        404,
      );
    if (cancel) invalidateCatalogInventory();
    if (!cancel)
      return NextResponse.json({ order: data }, { headers: privateHeaders });

    // Cancellation remains in the transactional RPC. Re-read through the
    // independently authorized details RPC so the response reflects the
    // committed status and its cancellation eligibility.
    const { data: updatedOrder, error: lookupError } = await client.rpc(
      "get_order",
      orderAccessArgs,
    );
    if (lookupError) throw rpcError(lookupError.message);
    if (!updatedOrder)
      throw new RequestError(
        "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.",
        404,
      );
    return NextResponse.json(
      { order: updatedOrder },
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
