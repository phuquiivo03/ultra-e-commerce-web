import "server-only";
import { validPaymentBank, type PaymentBank } from "@/lib/payments/vietqr";
import { shopZaloUrl } from "./support-contact";

export const paymentPolicy = {
  bank_transfer: true,
  vnpay: false,
  online: false,
} as const;
export function paymentBankConfiguration(): PaymentBank | null {
  const bank = {
    bankBin: process.env.PAYMENT_BANK_BIN?.trim() ?? "",
    bankName: process.env.PAYMENT_BANK_NAME?.trim() ?? "",
    accountNumber: process.env.PAYMENT_BANK_ACCOUNT_NUMBER?.trim() ?? "",
    accountName: process.env.PAYMENT_BANK_ACCOUNT_NAME?.trim() ?? "",
    zaloUrl: shopZaloUrl() ?? "",
  };
  return validPaymentBank(bank) ? bank : null;
}
export function checkoutPaymentConfiguration() {
  const ready =
    paymentPolicy.bank_transfer && Boolean(paymentBankConfiguration());
  return {
    paymentMethods: ready ? ["bank_transfer"] : [],
    bankTransferError: ready
      ? null
      : "Chuyển khoản VietQR tạm chưa sẵn sàng. Vui lòng liên hệ cửa hàng.",
  };
}

export function paymentReviewAfterHours() {
  const hours = Number(process.env.PAYMENT_REVIEW_AFTER_HOURS);
  return Number.isInteger(hours) && hours >= 1 && hours <= 8760 ? hours : null;
}
