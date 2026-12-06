export type PaymentMethod = "cod" | "bank_transfer" | "online";
export type PaymentStatus =
  | "unpaid"
  | "pending"
  | "verifying"
  | "paid"
  | "failed"
  | "cancelled"
  | "expired";
export type OrderStatus =
  | "pending_confirmation"
  | "confirmed"
  | "processing"
  | "shipping"
  | "delivered"
  | "cancelled";

// Demonstration coverage, not a production administrative address directory.
export const mockLocations = [
  {
    id: "hcm",
    name: "TP. Hồ Chí Minh",
    wards: ["Phường Sài Gòn", "Phường Bến Thành", "Phường Thủ Đức"],
  },
  {
    id: "hanoi",
    name: "Hà Nội",
    wards: ["Phường Hoàn Kiếm", "Phường Ba Đình"],
  },
  {
    id: "danang",
    name: "Đà Nẵng",
    wards: ["Phường Hải Châu", "Phường Thanh Khê"],
  },
  {
    id: "remote",
    name: "Khu vực chưa hỗ trợ (mô phỏng)",
    wards: ["Địa chỉ thử nghiệm"],
  },
];
export const shippingMethods = [
  {
    id: "standard",
    name: "Giao hàng tiêu chuẩn",
    fee: 25000,
    estimate: "2–4 ngày làm việc",
    regions: ["hcm", "hanoi", "danang"],
  },
  {
    id: "express",
    name: "Giao hàng nhanh",
    fee: 45000,
    estimate: "1–2 ngày làm việc",
    regions: ["hcm", "hanoi"],
  },
];
export const paymentMethods: {
  id: PaymentMethod;
  name: string;
  description: string;
}[] = [
  {
    id: "cod",
    name: "Thanh toán khi nhận hàng (COD)",
    description: "Thanh toán khi nhận linh kiện. Đơn mô phỏng, không thu tiền.",
  },
  {
    id: "bank_transfer",
    name: "Chuyển khoản ngân hàng (VietQR)",
    description: "Xem hướng dẫn chuyển khoản minh họa sau khi đặt hàng.",
  },
  {
    id: "online",
    name: "Thanh toán trực tuyến",
    description: "Thử các kết quả thanh toán trong môi trường mô phỏng.",
  },
];
export const coupons = [
  {
    code: "MACHMO10",
    percent: 10,
    minimum: 100000,
    cap: 50000,
    expired: false,
  },
  { code: "HETHAN", percent: 10, minimum: 0, cap: 50000, expired: true },
];
export const mockVerificationCode = "DEMO123";
export const paymentLabels: Record<PaymentStatus, string> = {
  unpaid: "Chưa thanh toán · trả khi nhận hàng",
  pending: "Chờ thanh toán",
  verifying: "Đang xác minh",
  paid: "Đã thanh toán",
  failed: "Thanh toán thất bại",
  cancelled: "Đã hủy thanh toán",
  expired: "Hết hạn thanh toán",
};
export const orderLabels: Record<OrderStatus, string> = {
  pending_confirmation: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị hàng",
  shipping: "Đang giao hàng",
  delivered: "Đã giao hàng",
  cancelled: "Đã hủy đơn hàng",
};
