import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { OrderList } from "@/components/admin/orders/order-list";
import { OrderDetailView } from "@/components/admin/orders/order-detail";
import type {
  OrderDetail,
  OrderFilters,
  OrderListResult,
} from "@/lib/admin/orders/model";
import type { Permission } from "@/lib/auth/permissions";
type Seed = {
  filters: OrderFilters;
  initial: OrderListResult;
  capabilities: Partial<Record<Permission, boolean>>;
  order: OrderDetail | null;
  backQuery: string;
};
declare global {
  interface Window {
    omsNavigate: (href?: string) => void;
  }
}
function Harness() {
  const [seed, setSeed] = useState<Seed | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = async (href?: string) => {
      if (href) window.history.pushState(null, "", href);
      try {
        const response = await fetch(
          `/test/data?path=${encodeURIComponent(window.location.pathname + window.location.search)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Không thể tải dữ liệu thử nghiệm.");
        setSeed(await response.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Không thể tải.");
      }
    };
    window.omsNavigate = load;
    const pop = () => load();
    window.addEventListener("popstate", pop);
    load();
    return () => window.removeEventListener("popstate", pop);
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!seed) return <p>Đang tải…</p>;
  return seed.order ? (
    <OrderDetailView
      order={seed.order}
      capabilities={seed.capabilities}
      backQuery={seed.backQuery}
    />
  ) : (
    <OrderList
      initial={seed.initial}
      filters={seed.filters}
      capabilities={seed.capabilities}
    />
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
