export const maxInventoryChanges = 5000;
export const maxStock = 2_147_483_647;

export function isStockQuantity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= maxStock;
}
