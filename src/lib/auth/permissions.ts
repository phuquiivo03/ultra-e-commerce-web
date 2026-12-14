import { p1Permissions } from "@/lib/admin/orders/operations";
import { sourcingPermissions } from "@/lib/sourcing/model";
export const permissions = [
  "admin.access",
  "products.read",
  "products.create",
  "products.update",
  "products.publish",
  "products.hide",
  "products.duplicate",
  "products.delete",
  "products.pricing.manage",
  "inventory.manage",
  "categories.manage",
  "brands.manage",
  "specifications.manage",
  "media.manage",
  "roles.manage",
  "vouchers.manage",
  "orders.read",
  "orders.confirm",
  "orders.pack",
  "orders.ship",
  "orders.complete",
  "orders.cancel",
  "orders.notes.read",
  "orders.notes.manage",
  "orders.payment.manage",
  "orders.activity.read",
  ...p1Permissions,
  ...sourcingPermissions,
] as const;

export type Permission = (typeof permissions)[number];
