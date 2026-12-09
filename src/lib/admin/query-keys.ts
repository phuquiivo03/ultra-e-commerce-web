import type { OrderFilters } from "./orders/model";
import type { SourcingFilters } from "@/lib/sourcing/model";

export const adminQueryKeys = {
  all: ["admin"] as const,
  products: {
    all: ["admin", "products"] as const,
    list: (filters: Record<string, unknown>) =>
      ["admin", "products", "list", filters] as const,
    detail: (id: string) => ["admin", "products", "detail", id] as const,
  },
  references: {
    all: ["admin", "references"] as const,
  },
  orders: {
    all: ["admin", "orders"] as const,
    capabilities: ["admin", "orders", "capabilities"] as const,
    list: (filters: OrderFilters, search: string) =>
      ["admin", "orders", "list", filters, search] as const,
    detail: (id: string) => ["admin", "orders", "detail", id] as const,
  },
  sourcing: {
    all: ["admin", "sourcing"] as const,
    list: (filters: SourcingFilters, search: string) =>
      ["admin", "sourcing", "list", filters, search] as const,
    detail: (id: string) => ["admin", "sourcing", "detail", id] as const,
    count: ["admin", "sourcing", "count"] as const,
  },
} as const;

