export type VoucherVisibility = "public" | "assigned";
export type VoucherDiscountType = "percent" | "fixed";

export type Voucher = {
  code: string;
  discountType: VoucherDiscountType;
  value: number;
  minimum: number;
  expiresAt: string;
  visibility: VoucherVisibility;
  used: boolean;
};

export type AdminVoucher = {
  id: string;
  version: number;
  code: string;
  visibility: VoucherVisibility;
  discount_type: VoucherDiscountType;
  value: number;
  min_order: number;
  expires_at: string;
  is_active: boolean;
  status: "active" | "inactive" | "expired";
};

export type VoucherAccount = {
  userId: string;
  email: string;
  name: string | null;
  used?: boolean;
};

export function normalizeVoucherCode(code: string) {
  return code.trim().toUpperCase();
}

export const voucherCodePattern = /^[A-Z0-9][A-Z0-9_-]{0,29}$/;
export const voucherExpiryFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
