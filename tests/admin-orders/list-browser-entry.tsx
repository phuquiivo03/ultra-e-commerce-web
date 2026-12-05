import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrderList } from "@/components/admin/orders/order-list";
import LoadingOrders from "@/app/admin/orders/loading";
import type { OrderListResult, OrderFilters } from "@/lib/admin/orders/model";
import type { Permission } from "@/lib/auth/permissions";

type Seed = {
  filters: OrderFilters;
  initial: OrderListResult;
  capabilities: Partial<Record<Permission, boolean>>;
};

function ListHarness() {
  const [seed, setSeed] = useState<Seed | null>(null);
  useEffect(() => {
    const load = async (href?: string) => {
      if (href) window.history.pushState(null, "", href);
      const response = await fetch(
        `/test/data?path=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      setSeed(await response.json());
    };
    window.omsNavigate = load;
    load();
  }, []);
  return (
    <AdminShell
      name="Nhân viên kiểm thử"
      email="staff@example.invalid"
      canReadOrders
    >
      {new URLSearchParams(window.location.search).has("skeleton") || !seed ? (
        <LoadingOrders />
      ) : (
        <OrderList {...seed} />
      )}
    </AdminShell>
  );
}

createRoot(document.getElementById("root")!).render(<ListHarness />);
