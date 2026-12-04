import "server-only";
import { sendEmail, EmailDeliveryError } from "@/lib/email/send-email";
import { orderConfirmationEmail } from "@/lib/email/templates/order-confirmation";
import type { OrderSummary } from "@/lib/checkout-client";

export type OrderEmailRecipient = {
  name: string;
  email?: string;
  phone: string;
  address: string;
  ward: string;
  city: string;
};

/**
 * Call only after create_order succeeds. Its request hash binds the accepted
 * recipient fields to the persisted order, including on idempotent retries.
 */
export async function sendOrderConfirmation(
  order: OrderSummary,
  recipient: OrderEmailRecipient,
): Promise<void> {
  try {
    // Email is optional at checkout, for both guests and signed-in customers.
    if (!recipient.email?.trim()) return;

    const content = orderConfirmationEmail({
      code: order.code,
      createdAt: order.createdAt,
      customerName: recipient.name.trim(),
      phone: recipient.phone,
      address: `${recipient.address.trim()}, ${recipient.ward}, ${recipient.city}`,
      paymentMethod: order.paymentMethod,
      subtotal: order.subtotal,
      discount: order.discount,
      shippingFee: order.shippingFee,
      total: order.total,
      // The RPC returns persisted item snapshots in a deterministic order.
      items: order.items,
    });

    await sendEmail({
      ...content,
      to: recipient.email.trim(),
      idempotencyKey: `order-confirmation/${order.id}`,
      tags: [{ name: "category", value: "order_confirmation" }],
    });
  } catch (error) {
    // A notification failure must never turn a committed order into a checkout
    // failure. Log identifiers only; do not log email, address, body or API key.
    console.error("[order-confirmation] Email delivery failed", {
      orderId: order.id,
      code:
        error instanceof EmailDeliveryError ? error.code : "unexpected_error",
      statusCode: error instanceof EmailDeliveryError ? error.statusCode : null,
    });
  }
}
