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
] as const;

export type Permission = (typeof permissions)[number];
