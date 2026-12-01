export type ProfileValues = { full_name: string; phone: string; address: string };
export type ProfileErrors = Partial<Record<keyof ProfileValues, string>>;
export type ProfileResult =
  | { success: true; data: ProfileValues }
  | { success: false; errors: ProfileErrors };

export function normalizeVietnamesePhone(value: string): string | null {
  if (!/^[+\d\s().-]+$/.test(value) || value.length > 40) return null;
  let phone = value.replace(/[\s().-]/g, "");
  if (phone.startsWith("0084")) phone = `0${phone.slice(4)}`;
  else if (phone.startsWith("+84")) phone = `0${phone.slice(3)}`;
  else if (phone.startsWith("84")) phone = `0${phone.slice(2)}`;
  return /^0[35789]\d{8}$/.test(phone) ? phone : null;
}

// Shared by the browser and every authoritative server completion check.
// The repository uses dependency-free validation for its existing forms.
export function validateProfile(input: Record<string, unknown>): ProfileResult {
  const full_name = typeof input.full_name === "string"
    ? input.full_name.normalize("NFC").trim().replace(/\s+/g, " ") : "";
  const address = typeof input.address === "string"
    ? input.address.normalize("NFC").trim() : "";
  const phone = typeof input.phone === "string" ? normalizeVietnamesePhone(input.phone) : null;
  const errors: ProfileErrors = {};
  if (!full_name || full_name.length > 120 || !/\p{L}/u.test(full_name) || /[\p{Cc}\p{Cf}]/u.test(full_name))
    errors.full_name = "Vui lòng nhập họ tên hợp lệ, tối đa 120 ký tự.";
  if (!phone) errors.phone = "Vui lòng nhập số di động Việt Nam hợp lệ (ví dụ: 0912 345 678).";
  if (!address || address.length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(address))
    errors.address = "Vui lòng nhập địa chỉ nhận hàng, tối đa 500 ký tự.";
  return Object.keys(errors).length
    ? { success: false, errors }
    : { success: true, data: { full_name, phone: phone!, address } };
}

export function isProfileComplete(profile: Partial<Record<keyof ProfileValues, string | null>> | null | undefined): boolean {
  return !!profile && validateProfile(profile).success;
}

export type ProfileSaveResponse =
  | { ok: true; next: string }
  | { ok: false; message: string; errors?: ProfileErrors; login?: string };
