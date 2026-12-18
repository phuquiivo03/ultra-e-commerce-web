// Safe payment-only values. Server environment access lives in server/payment-config.
export type PaymentBank = {
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  zaloUrl: string;
};
export function validPaymentBank(value: unknown): value is PaymentBank {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const b = value as Record<string, unknown>;
  return (
    Object.keys(b).length === 5 &&
    typeof b.bankBin === "string" &&
    /^\d{6}$/.test(b.bankBin) &&
    typeof b.bankName === "string" &&
    b.bankName.trim().length >= 2 &&
    b.bankName.length <= 80 &&
    typeof b.accountNumber === "string" &&
    /^\d{6,19}$/.test(b.accountNumber) &&
    typeof b.accountName === "string" &&
    /^[A-Z][A-Z0-9 ]{4,49}$/.test(b.accountName) &&
    typeof b.zaloUrl === "string" &&
    /^https:\/\/zalo\.me\/(?:g\/)?[A-Za-z0-9_-]{3,100}$/.test(b.zaloUrl)
  );
}
export function vietQrUrl(bank: PaymentBank, total: number, reference: string) {
  if (
    !validPaymentBank(bank) ||
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    total > 999999999999 ||
    !/^[A-Z0-9]{22}$/.test(reference)
  )
    throw new Error(
      "Thông tin chuyển khoản không hợp lệ. Vui lòng liên hệ cửa hàng.",
    );
  // SVG is the provider's current recommended format; the server rasterizes it
  // for a sharp, downloadable PNG. No customer identity is sent to the provider.
  const url = new URL(
    `https://img.vietqr.io/image/${bank.bankBin}-${bank.accountNumber}-compact2.svg`,
  );
  url.search = new URLSearchParams({
    amount: String(total),
    addInfo: reference,
    accountName: bank.accountName,
  }).toString();
  return url;
}
