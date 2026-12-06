import { NextResponse } from "next/server";
import {
  checkOrigin,
  guestContext,
  rateLimit,
  privateHeaders,
  publicError,
} from "@/lib/server/security";
import {
  createPrivilegedSupabase,
  deploymentEnvironment,
} from "@/lib/supabase/server";
import { checkoutPaymentConfiguration } from "@/lib/server/payment-config";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await rateLimit(request, "checkout-context", 100, 3600);
    const guest = await guestContext(true);
    void guest;
    let query = createPrivilegedSupabase()
      .from("shipping_methods")
      .select("id,code,name,fee,regions,estimate,is_test")
      .eq("is_active", true)
      .order("fee");
    if (deploymentEnvironment() === "production")
      query = query.eq("is_test", false);
    const { data, error } = await query;
    if (error) throw new Error();
    return NextResponse.json(
      {
        shippingMethods: data,
        ...checkoutPaymentConfiguration(),
        test: deploymentEnvironment() !== "production",
      },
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
