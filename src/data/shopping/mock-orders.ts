import { createOrderSnapshot, type MockOrder } from "@/lib/shopping";
import { resolveShoppingProduct } from "@/lib/shopping-catalog";

// Opt-in lookup examples, derived from the existing catalog. No customer data.
const example = createOrderSnapshot(
  {
    source: "buy_now",
    id: "demo-fixture",
    items: [{ product: resolveShoppingProduct("demo-dht11")!, quantity: 2 }],
  },
  "standard",
  "online",
  "",
  "MM-DEMO-BASE",
  new Date("2026-12-01T02:00:00.000Z"),
);
export const mockOrderFixtures: MockOrder[] = [
  {
    ...example,
    id: "MM-DEMO-PAID",
    sessionId: "fixture-paid",
    status: "shipping",
    paymentStatus: "paid",
  },
  {
    ...example,
    id: "MM-DEMO-PENDING",
    sessionId: "fixture-pending",
    paymentStatus: "pending",
  },
  {
    ...example,
    id: "MM-DEMO-FAILED",
    sessionId: "fixture-failed",
    paymentStatus: "failed",
  },
  {
    ...example,
    id: "MM-DEMO-CANCELLED",
    sessionId: "fixture-cancelled",
    status: "cancelled",
    paymentStatus: "cancelled",
  },
  {
    ...example,
    id: "MM-DEMO-DELIVERED",
    sessionId: "fixture-delivered",
    status: "delivered",
    paymentStatus: "paid",
  },
];
