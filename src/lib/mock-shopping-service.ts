import {
  ORDERS_KEY,
  createOrderSnapshot,
  validateCheckout,
  type CheckoutFields,
  type CheckoutSession,
  type MockOrder,
} from "@/lib/shopping";
import {
  shippingMethods,
  paymentMethods,
  type PaymentMethod,
  type PaymentStatus,
  type OrderStatus,
} from "@/data/shopping/config";
import { loadProvinces, loadWards, shippingRegion } from "@/lib/locations";

export function readMockOrders(): MockOrder[] {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "null");
    if (saved?.version !== 1 || !Array.isArray(saved.orders)) return [];
    return saved.orders
      .filter(
        (order: MockOrder) =>
          order &&
          typeof order.id === "string" &&
          typeof order.sessionId === "string" &&
          Number.isFinite(Date.parse(order.createdAt)) &&
          Number.isFinite(Date.parse(order.paymentDeadline)) &&
          Array.isArray(order.items) &&
          order.items.length > 0 &&
          order.items.every(
            (item) =>
              item &&
              typeof item.productId === "string" &&
              typeof item.name === "string" &&
              typeof item.sku === "string" &&
              Number.isSafeInteger(item.quantity) &&
              item.quantity > 0 &&
              Number.isSafeInteger(item.unitPrice) &&
              item.unitPrice >= 0 &&
              item.subtotal === item.quantity * item.unitPrice,
          ) &&
          [
            order.subtotal,
            order.discount,
            order.shippingFee,
            order.total,
          ].every((amount) => Number.isSafeInteger(amount) && amount >= 0) &&
          order.total === order.subtotal - order.discount + order.shippingFee &&
          typeof order.shippingName === "string" &&
          typeof order.estimate === "string" &&
          ["cod", "bank_transfer", "online"].includes(order.paymentMethod) &&
          [
            "unpaid",
            "pending",
            "verifying",
            "paid",
            "failed",
            "cancelled",
            "expired",
          ].includes(order.paymentStatus) &&
          [
            "pending_confirmation",
            "confirmed",
            "processing",
            "shipping",
            "delivered",
            "cancelled",
          ].includes(order.status),
      )
      .slice(-50)
      .map((order: MockOrder) => ({
        id: order.id,
        sessionId: order.sessionId,
        createdAt: order.createdAt,
        items: order.items.map((item) => ({
          productId: item.productId,
          name: item.name,
          sku: item.sku,
          variant: item.variant,
          image: item.image,
          href: item.href?.startsWith("/products/") ? item.href : undefined,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        })),
        subtotal: order.subtotal,
        discount: order.discount,
        shippingFee: order.shippingFee,
        total: order.total,
        coupon: typeof order.coupon === "string" ? order.coupon : "",
        shippingName: order.shippingName,
        estimate: order.estimate,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        status: order.status,
        paymentDeadline: order.paymentDeadline,
      }));
  } catch {
    return [];
  }
}
export function persistMockOrders(orders: MockOrder[]) {
  try {
    localStorage.setItem(
      ORDERS_KEY,
      JSON.stringify({ version: 1, orders: orders.slice(-50) }),
    );
    return true;
  } catch {
    return false;
  }
}
// Replace this boundary with an authenticated backend checkout operation later.
// Idempotency is scoped to the checkout session; retries return the same order.
export function checkoutPayload(fields: CheckoutFields) {
  return {
    recipient: {
      name: fields.name.trim(),
      phone: fields.phone.trim(),
      email: fields.email.trim(),
      city: fields.city,
      ward: fields.ward,
      address: fields.address.trim(),
      note: fields.note.trim(),
    },
    ...(fields.invoice
      ? {
          invoice: {
            company: fields.company.trim(),
            taxId: fields.taxId.trim(),
            address: fields.invoiceAddress.trim(),
            email: fields.invoiceEmail.trim(),
          },
        }
      : {}),
  };
}
export async function submitMockOrder(input: {
  session: CheckoutSession;
  fields: CheckoutFields;
  shippingId: string;
  paymentMethod: PaymentMethod;
  coupon: string;
  orders: MockOrder[];
  simulateFailure?: boolean;
}) {
  const existing = input.orders.find(
    (order) => order.sessionId === input.session.id,
  );
  if (existing) return existing;
  const validation = validateCheckout(input.fields);
  const firstError = Object.values(validation)[0];
  if (firstError) throw new Error(firstError);
  const payload = checkoutPayload(input.fields);
  const location = (await loadProvinces()).find(
    (item) => shippingRegion(item, [payload.recipient.city]) !== undefined,
  );
  const wards = location ? await loadWards(location.code) : [];
  if (
    !wards.some((ward) => ward.name === payload.recipient.ward) ||
    !shippingMethods.some(
      (method) =>
        method.id === input.shippingId &&
        shippingRegion(location, method.regions) !== undefined,
    )
  )
    throw new Error(
      "Địa chỉ hoặc vận chuyển chưa được hỗ trợ. Giỏ và biểu mẫu vẫn được giữ; hãy chọn lại địa chỉ.",
    );
  if (input.paymentMethod === "cod" || !paymentMethods.some((method) => method.id === input.paymentMethod))
    throw new Error("Chọn lại phương thức thanh toán.");
  if (input.simulateFailure)
    throw new Error(
      "Mô phỏng lỗi tạo đơn. Chưa tạo đơn hoặc xóa sản phẩm; thông tin vừa nhập vẫn được giữ. Hãy tắt mô phỏng lỗi và thử lại.",
    );
  const id = `MM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  return createOrderSnapshot(
    input.session,
    input.shippingId,
    input.paymentMethod,
    input.coupon,
    id,
  );
}
export function simulatePayment(
  order: MockOrder,
  status: PaymentStatus,
): MockOrder {
  if (
    order.paymentStatus === "paid" ||
    order.status === "cancelled" ||
    order.paymentMethod === "cod"
  )
    return order;
  if (new Date(order.paymentDeadline).getTime() <= Date.now())
    return { ...order, paymentStatus: "expired" };
  return { ...order, paymentStatus: status };
}
export function retryMockPayment(order: MockOrder): MockOrder {
  if (order.paymentStatus === "paid" || order.status === "cancelled")
    return order;
  return {
    ...order,
    paymentStatus: "pending",
    paymentDeadline: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}
export function simulateOrderStatus(
  order: MockOrder,
  status: OrderStatus,
): MockOrder {
  if (status === "delivered" && order.paymentMethod === "cod")
    return { ...order, status, paymentStatus: "paid" };
  return { ...order, status };
}
