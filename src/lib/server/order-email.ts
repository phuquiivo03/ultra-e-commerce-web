import "server-only";
import { sendEmail, EmailDeliveryError } from "@/lib/email/send-email";
import { orderConfirmationEmail } from "@/lib/email/templates/order-confirmation";
import { currency } from "@/lib/format";
import type { OrderSummary } from "@/lib/checkout-client";

export type OrderEmailRecipient = {
  name: string;
  email?: string;
  phone: string;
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
      phone: `***${recipient.phone.slice(-3)}`,
      address: `***, ${recipient.city}`,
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

export async function sendNewOrderNotification(order: OrderSummary): Promise<void> {
  const to = process.env.BUSSINESS_EMAIL?.trim();
  if (!to) return;

  try {
    // create_order generates the code from a fixed prefix and hex characters.
    const reference = `Mã đơn hàng: ${order.code}`;
    const total = `Tổng đơn hàng: ${currency.format(order.total)}`;
    const message = "Có đơn hàng mới. Vui lòng mở mục Đơn hàng trong trang quản trị để xem chi tiết.";
    await sendEmail({
      to,
      subject: `[VOLT Store] Đơn hàng mới – ${order.code}`,
      text: `${message}\n\n${reference}\n${total}`,
      html: `<p>${message}</p><p>${reference}<br>${total}</p>`,
      idempotencyKey: `new-order-notification/${order.id}`,
      tags: [{ name: "category", value: "order_new_admin" }],
    });
  } catch (error) {
    console.error("[new-order-notification] Email delivery failed", {
      orderId: order.id,
      code: error instanceof EmailDeliveryError ? error.code : "unexpected_error",
      statusCode: error instanceof EmailDeliveryError ? error.statusCode : null,
    });
  }
}
