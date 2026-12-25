import { NextResponse } from "next/server";
import { getCustomer, customerDisplay } from "@/lib/auth/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { checkOrigin, readJson, privateHeaders, RequestError } from "@/lib/server/security";
import { validateDeliveryProfile, type ProfileSaveResponse } from "@/lib/auth/profile";
import { loginPath, safeReturnPath } from "@/lib/auth/navigation";
import { resolveDeliveryLocation } from "@/lib/server/delivery-location";

export async function GET() {
  try {
    const customer = await getCustomer();
    const display = customer ? customerDisplay(customer) : null;
    return NextResponse.json({
      customer: display && { name: display.name, avatar: display.avatar },
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ customer: null }, { status: 503, headers: privateHeaders });
  }
}

export async function POST(request: Request) {
  const respond = (body: ProfileSaveResponse, status = 200) => NextResponse.json(body, { status, headers: privateHeaders });
  try {
    checkOrigin(request);
    const body = await readJson(request, 8192);
    const next = safeReturnPath(body.next);
    const client = await createServerSupabase();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return respond({ ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", login: loginPath(next) }, 401);
    if (Object.keys(body).some(key => !["full_name", "phone", "address", "province_code", "ward_code", "next", "onboarding"].includes(key)))
      return respond({ ok: false, message: "Thông tin gửi lên không hợp lệ." }, 400);
    const validated = validateDeliveryProfile(body);
    if (!validated.success) return respond({ ok: false, message: "Vui lòng kiểm tra thông tin đã nhập.", errors: validated.errors }, 422);
    const { province, ward } = await resolveDeliveryLocation(
      Number(validated.data.province_code), Number(validated.data.ward_code),
    );
    if (!province || !ward) return respond({
      ok: false,
      message: "Vui lòng kiểm tra địa chỉ giao hàng.",
      errors: province
        ? { ward_code: "Chọn phường / xã thuộc tỉnh / thành phố đã chọn." }
        : { province_code: "Chọn tỉnh / thành phố trong danh sách." },
    }, 422);
    const profile = { ...validated.data, province_code: province.code, ward_code: ward.code };
    // INSERT ... DO NOTHING is idempotent and does not overwrite existing data.
    // A normal upsert would also UPDATE id, which the deliberate column grants deny.
    const { error: insertError } = await client.from("profiles").upsert(
      { id: user.id, ...profile }, { onConflict: "id", ignoreDuplicates: true },
    );
    if (insertError) throw insertError;
    const { error: updateError } = await client.from("profiles").update(profile)
      .eq("id", user.id).select("id").single();
    if (updateError) throw updateError;
    return respond({ ok: true, next: body.onboarding === true ? next : "/account/profile" });
  } catch (error) {
    return respond({ ok: false, message: error instanceof RequestError ? error.message : "Chưa thể lưu hồ sơ. Thông tin đã nhập vẫn được giữ; vui lòng thử lại." }, error instanceof RequestError ? error.status : 503);
  }
}
