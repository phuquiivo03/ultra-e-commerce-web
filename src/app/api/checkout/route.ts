import { invalidateCatalogInventory } from "@/lib/catalog/cache";
import { after, NextResponse } from "next/server";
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
import {
  sendNewOrderNotification,
  sendOrderConfirmation,
  type OrderEmailRecipient,
} from "@/lib/server/order-email";
import type { OrderSummary } from "@/lib/checkout-client";
import { deliveryProvinceName } from "@/lib/delivery-address";

import { paymentBankConfiguration, paymentPolicy } from "@/lib/server/payment-config";

export const maxDuration = 30;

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
    if (body.paymentMethod !== "bank_transfer")
      throw new RequestError("Phương thức thanh toán chưa được hỗ trợ.");
    if (!paymentPolicy[body.paymentMethod]) throw new RequestError("Phương thức thanh toán tạm ngưng.", 503);
    const cityName = typeof body.city === "string" ? deliveryProvinceName(body.city) : undefined;
    if (!cityName) throw new RequestError("Chọn tỉnh / thành phố hợp lệ.");
    const proof =
      !user && guest ? orderProof(guest.session, body.idempotencyKey) : null;
    // Identity and test permission come exclusively from verified server context.
    const { data, error } = await client.rpc("create_order", {
      p_request: { ...body, cityName } as Json,
      p_payment_config: paymentBankConfiguration() as unknown as Json,
      p_actor_user: (user?.id ?? null) as unknown as string,
      p_guest_session_hash: (guest?.hash ?? null) as unknown as string,
      p_guest_proof_hash: (proof ? digest(proof) : null) as unknown as string,
      p_allow_test: deploymentEnvironment() !== "production",
    });
    if (error) {
      if (error.code === "PGRST202")
        console.error(
          "[checkout] create_order RPC unavailable: apply pending order migrations and reload the Supabase schema cache.",
          { code: error.code },
        );
      throw rpcError(error.message, error.code);
    }
    invalidateCatalogInventory();
    if (
      data &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      typeof data.id === "string"
    ) {
      // The successful RPC validates these fields and binds them to the order
      // through its request hash. Prices and items come only from its result.
      const recipient = body as OrderEmailRecipient;
      const order = data as unknown as OrderSummary;
      after(async () => {
        await Promise.all([
          sendOrderConfirmation(order, recipient),
          sendNewOrderNotification(order),
        ]);
      });
    }
    return NextResponse.json(
      { order: data, accessProof: proof },
      { headers: privateHeaders },
    );
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message, code: error instanceof RequestError ? error.code : undefined },
      { status: e.status, headers: privateHeaders },
    );
  }
}
