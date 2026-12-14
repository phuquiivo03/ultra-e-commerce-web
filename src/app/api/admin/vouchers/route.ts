import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/authorization";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  rateLimit,
  readJson,
  RequestError,
} from "@/lib/server/security";
import type { Json } from "@/lib/supabase/database.types";

const messages: Record<string, string> = {
  INVALID_VOUCHER:
    "Mã voucher phải có 1–30 ký tự, chỉ gồm chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.",
  INVALID_VOUCHER_INPUT: "Thông tin voucher chưa hợp lệ.",
  VOUCHER_CODE_EXISTS: "Mã voucher đã tồn tại.",
  VOUCHER_EDIT_CONFLICT:
    "Voucher vừa được cập nhật. Hãy tải lại danh sách trước khi lưu.",
  VOUCHER_ACCOUNT_UNAVAILABLE:
    "Không tìm thấy một tài khoản duy nhất với email này.",
};

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { client, user } = await requirePermission("vouchers.manage");
    await rateLimit(request, "admin-vouchers", 90, 60, user.id);
    const { action, ...input } = await readJson(request, 4096);
    if (
      typeof action !== "string" ||
      !["list", "save", "lookup", "assignments", "grant", "revoke"].includes(
        action,
      )
    )
      throw new RequestError("Thao tác không hợp lệ.");
    const { data, error } = await client.rpc("manage_vouchers", {
      p_action: action,
      p_data: input as Json,
    });
    if (error) {
      if (error.code === "42501")
        throw new RequestError("Bạn không có quyền quản lý voucher.", 403);
      if (messages[error.message])
        throw new RequestError(messages[error.message], 409);
      if (error.code.startsWith("22"))
        throw new RequestError(messages.INVALID_VOUCHER_INPUT);
      throw new Error("Voucher management unavailable");
    }
    return NextResponse.json({ data }, { headers: privateHeaders });
  } catch (error) {
    const e = publicError(error);
    return NextResponse.json(
      { error: e.message },
      { status: e.status, headers: privateHeaders },
    );
  }
}
