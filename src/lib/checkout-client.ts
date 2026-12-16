import type { PaymentBank } from "./payments/vietqr";
import type { CheckoutFields, CheckoutSession } from "./shopping";
export type ShippingMethod = {
  id: string;
  code: string;
  name: string;
  fee: number;
  regions: string[];
  estimate: string;
  is_test: boolean;
};
export type OrderSummary = {
  id: string;
  code: string;
  createdAt: string;
  status: string;
  paymentMethod: "cod" | "bank_transfer" | "store";
  paymentReference?: string | null;
  paymentBank?: PaymentBank | null;
  paymentReportedAt?: string | null;
  paymentVerifiedAt?: string | null;
  paymentStatus: "pending" | "paid" | "failed";
  recipientName?: string;
  phone?: string;
  address?: string;
  note?: string | null;
  canCancel?: boolean;
  confirmedAt?: string | null;
  packingAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  shippingIsTest?: boolean;
  shipment?: {
    carrier: string;
    trackingNumber: string | null;
    trackingUrl: string | null;
    estimatedDeliveryAt: string | null;
  } | null;
  subtotal: number;
  discount: number;
  couponCode?: string | null;
  shippingFee: number;
  total: number;
  shippingName: string | null;
  estimate: string | null;
  items: {
    productId: string | null;
    variantId: string | null;
    name: string;
    variant: string | null;
    sku: string | null;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
};
export class CheckoutRequestError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}
async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const data = await response.json();
  if (!response.ok)
    throw new CheckoutRequestError(data.error ?? "Không thể hoàn tất yêu cầu.", response.status, data.code);
  return data;
}
export const checkoutContext = () =>
  post<{ shippingMethods: ShippingMethod[]; test: boolean; paymentMethods: string[]; bankTransferError: string | null }>(
    "/api/checkout/context",
    {},
  );
export type CheckoutQuote = {
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  couponCode: string | null;
};
export type CheckoutQuoteInput = {
  items: { variantId: string; quantity: number }[];
  coupon?: string;
  shippingMethodId?: string;
  city?: string;
};
export const quoteCheckout = (input: CheckoutQuoteInput, signal?: AbortSignal) =>
  post<{ quote: CheckoutQuote }>("/api/checkout/quote", input, signal);

export function submitOrder(input: {
  session: CheckoutSession;
  fields: CheckoutFields;
  shippingId: string;
  paymentMethod: "bank_transfer";
  expectedTotal: number;
  coupon?: string;
}) {
  return post<{ order: OrderSummary; accessProof: string | null }>(
    "/api/checkout",
    {
      idempotencyKey: input.session.id,
      items: input.session.items.map((i) => ({
        variantId: i.product.variantId ?? i.product.id,
        quantity: i.quantity,
      })),
      name: input.fields.name.trim(),
      phone: input.fields.phone.replace(/[\s.-]/g, ""),
      email: input.fields.email.trim(),
      city: input.fields.city,
      ward: input.fields.ward,
      address: input.fields.address.trim(),
      note: input.fields.note.trim(),
      shippingMethodId: input.shippingId,
      paymentMethod: input.paymentMethod,
      expectedTotal: input.expectedTotal,
      coupon: input.coupon,
      invoice: input.fields.invoice,
    },
  );
}
export const lookupOrder = (code: string, proof = "") =>
  post<{ order: OrderSummary }>("/api/orders/lookup", { code, proof });
export const cancelOrder = (code: string, proof = "") =>
  post<{ order: OrderSummary }>("/api/orders/cancel", { code, proof });

export const reportBankTransfer = (code: string, proof = "") =>
  post<{ order: OrderSummary }>("/api/orders/payment/report", { code, proof });
