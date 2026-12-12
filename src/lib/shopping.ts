import type { CartItem } from "@/lib/pricing";
import type { Product } from "@/data/storefront";
import { lineTotal, quantityError, unitPrice } from "@/lib/pricing";
import { resolveShoppingProduct } from "@/lib/shopping-catalog";
import {
  coupons,
  shippingMethods,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/data/shopping/config";

export type CheckoutSession = {
  source: "cart" | "buy_now";
  items: CartItem[];
  id: string;
};
export type OrderLine = {
  productId: string;
  name: string;
  sku: string;
  variant?: string;
  image: string;
  href?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};
export type MockOrder = {
  id: string;
  sessionId: string;
  createdAt: string;
  items: OrderLine[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  coupon: string;
  shippingName: string;
  estimate: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  paymentDeadline: string;
};
export const CART_KEY = "machmo.cart.v1";
export const CHECKOUT_KEY = "machmo.checkout.v1";
export const ORDERS_KEY = "machmo.orders.v1";
export function sameFavoriteProduct(left: Product, right: Product) {
  return (left.databaseId ?? left.id) === (right.databaseId ?? right.id);
}
export function cartSubtotal(items: CartItem[]) {
  return items.reduce(
    (sum, item) =>
      sum +
      (Number.isSafeInteger(item.quantity) && item.quantity > 0
        ? lineTotal(item.product, item.quantity)
        : 0),
    0,
  );
}
export function selectionError(items: CartItem[]) {
  if (items.length > 50)
    return "Mỗi lần thanh toán tối đa 50 loại sản phẩm. Hãy chọn một phần giỏ hàng.";
  if (!items.length)
    return "Chưa chọn sản phẩm để thanh toán. Giỏ hàng của bạn vẫn được giữ lại.";
  for (const item of items) {
    const product = item.product.variantId
      ? item.product
      : resolveShoppingProduct(item.product.id);
    if (!product)
      return "Có sản phẩm không còn trong danh mục mẫu. Vui lòng trở lại giỏ hàng để bỏ sản phẩm này.";
    const error = quantityError(product, item.quantity);
    if (error) return `${product.name}: ${error} Giỏ hàng vẫn được giữ lại.`;
  }
  return "";
}
export function couponResult(code: string, subtotal: number) {
  if (!code.trim()) return { discount: 0, error: "" };
  const coupon = coupons.find(
    (item) => item.code === code.trim().toUpperCase(),
  );
  if (!coupon)
    return { discount: 0, error: "Mã không hợp lệ. Thử mã mẫu MACHMO10." };
  if (coupon.expired)
    return {
      discount: 0,
      error: "Mã giảm giá đã hết hạn. Hãy xóa hoặc dùng mã khác.",
    };
  if (subtotal < coupon.minimum)
    return {
      discount: 0,
      error: "Mã MACHMO10 áp dụng cho tiền hàng từ 100.000đ.",
    };
  return {
    discount: Math.min(
      subtotal,
      coupon.cap,
      Math.floor((subtotal * coupon.percent) / 100),
    ),
    error: "",
  };
}
export function checkoutTotals(items: CartItem[], shippingFee = 0, code = "") {
  const subtotal = cartSubtotal(items);
  const coupon = couponResult(code, subtotal);
  return {
    subtotal,
    discount: coupon.discount,
    shippingFee,
    total: Math.max(0, subtotal - coupon.discount + shippingFee),
  };
}
export function serializeCart(items: CartItem[]) {
  return JSON.stringify({
    version: 1,
    lines: items.map((item) => ({
      id: item.product.id,
      quantity: item.quantity,
      selected: item.selected !== false,
    })),
  });
}
export function restoreCart(raw: string | null): CartItem[] {
  try {
    const parsed = JSON.parse(raw ?? "null");
    if (parsed?.version !== 1 || !Array.isArray(parsed.lines)) return [];
    const seen = new Set<string>();
    return parsed.lines
      .slice(0, 500)
      .flatMap((line: { id: string; quantity: number; selected?: boolean }) => {
        if (!line || typeof line.id !== "string" || seen.has(line.id))
          return [];
        const product = resolveShoppingProduct(line.id);
        if (
          !product ||
          !Number.isSafeInteger(line.quantity) ||
          line.quantity < 1
        )
          return [];
        seen.add(line.id);
        return [
          {
            product,
            quantity: line.quantity,
            selected: line.selected !== false,
          },
        ];
      });
  } catch {
    return [];
  }
}
export function serializeCheckout(session: CheckoutSession) {
  return JSON.stringify({
    version: 1,
    source: session.source,
    id: session.id,
    cart: serializeCart(session.items),
  });
}
export function restoreCheckout(raw: string | null): CheckoutSession | null {
  try {
    const parsed = JSON.parse(raw ?? "null");
    if (
      parsed?.version !== 1 ||
      !["cart", "buy_now"].includes(parsed.source) ||
      typeof parsed.id !== "string"
    )
      return null;
    return {
      source: parsed.source,
      id: parsed.id,
      items: restoreCart(parsed.cart),
    };
  } catch {
    return null;
  }
}
export type CheckoutFields = {
  name: string;
  phone: string;
  email: string;
  city: string;
  ward: string;
  address: string;
  note: string;
  invoice: boolean;
  company: string;
  taxId: string;
  invoiceAddress: string;
  invoiceEmail: string;
};
export function validateCheckout(fields: CheckoutFields) {
  const errors: Partial<Record<keyof CheckoutFields, string>> = {};
  if (fields.name.trim().length < 2)
    errors.name = "Nhập họ và tên người nhận (ít nhất 2 ký tự).";
  if (!/^(0\d{9}|\+84\d{9})$/.test(fields.phone.replace(/[\s.-]/g, "")))
    errors.phone = "Nhập số điện thoại Việt Nam hợp lệ (10 số hoặc +84).";
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))
    errors.email = "Kiểm tra lại địa chỉ email.";
  if (!fields.city) errors.city = "Chọn tỉnh / thành phố.";
  if (!fields.ward) errors.ward = "Chọn phường / xã.";
  if (fields.address.trim().length < 5)
    errors.address = "Nhập số nhà và tên đường (ít nhất 5 ký tự).";
  if (fields.invoice) {
    if (!fields.company.trim()) errors.company = "Nhập tên công ty.";
    if (!/^\d{10}(-\d{3})?$/.test(fields.taxId))
      errors.taxId = "Nhập mã số thuế 10 số, có thể kèm mã chi nhánh 3 số.";
    if (!fields.invoiceAddress.trim())
      errors.invoiceAddress = "Nhập địa chỉ xuất hóa đơn.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.invoiceEmail))
      errors.invoiceEmail = "Nhập email nhận hóa đơn hợp lệ.";
  }
  return errors;
}
// Customer fields are intentionally absent from this durable snapshot.
export function createOrderSnapshot(
  session: CheckoutSession,
  shippingId: string,
  method: PaymentMethod,
  code: string,
  id: string,
  now = new Date(),
): MockOrder {
  const shipping = shippingMethods.find((item) => item.id === shippingId);
  if (!shipping) throw new Error("Chọn lại phương thức vận chuyển.");
  const error =
    selectionError(session.items) ||
    couponResult(code, cartSubtotal(session.items)).error;
  if (error) throw new Error(error);
  return {
    id,
    sessionId: session.id,
    createdAt: now.toISOString(),
    items: session.items.map(({ product, quantity }) => ({
      productId: product.id,
      name: product.name,
      sku: product.sku ?? product.id,
      variant: product.variantLabel,
      image: product.image,
      href: product.detailHref,
      quantity,
      unitPrice: unitPrice(product, quantity),
      subtotal: lineTotal(product, quantity),
    })),
    ...checkoutTotals(session.items, shipping.fee, code),
    coupon: code,
    shippingName: shipping.name,
    estimate: shipping.estimate,
    paymentMethod: method,
    paymentStatus: method === "cod" ? "unpaid" : "pending",
    status: "pending_confirmation",
    paymentDeadline: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
  };
}
export function completeCart(cart: CartItem[], session: CheckoutSession) {
  if (session.source === "buy_now") return cart;
  return cart.flatMap((line) => {
    const ordered = session.items.find(
      (item) => item.product.id === line.product.id,
    );
    const quantity = line.quantity - (ordered?.quantity ?? 0);
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
}
