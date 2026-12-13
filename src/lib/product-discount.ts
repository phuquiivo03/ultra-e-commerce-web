export function parseDiscountPercent(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100) {
    throw new Error("Giảm giá phải là số nguyên từ 0 đến 100%.");
  }
  return value;
}

export function discountedPrice(price: number, discountPercent = 0): number {
  // Round the payable unit price once, before multiplying by quantity.
  return Math.round((price * (100 - discountPercent)) / 100);
}
