"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { adminQueryKeys } from "@/lib/admin/query-keys";

function CacheLifecycle({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const invalidate = (event: Event) => {
      const resources = (event as CustomEvent<{ resources?: string[] }>).detail?.resources ?? [];
      for (const resource of resources) {
        const keys = resource === "products"
          ? adminQueryKeys.products.all
          : resource === "references"
            ? adminQueryKeys.references.all
            : resource === "sourcing"
              ? adminQueryKeys.sourcing.all
              : resource === "order-capabilities"
                ? adminQueryKeys.orders.capabilities
              : adminQueryKeys.orders.all;
        void queryClient.invalidateQueries({ queryKey: keys });
      }
    };
    const clear = () => queryClient.clear();
    window.addEventListener("machmo:admin-cache-invalidate", invalidate);
    window.addEventListener("machmo:admin-cache-clear", clear);
    const supabase = createBrowserSupabase();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session?.user?.id && session.user.id !== userId))
        queryClient.clear();
    });
    return () => {
      window.removeEventListener("machmo:admin-cache-invalidate", invalidate);
      window.removeEventListener("machmo:admin-cache-clear", clear);
      data.subscription.unsubscribe();
    };
  }, [queryClient, userId]);
  return null;
}

export function AdminQueryProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId: string;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            gcTime: 15 * 60 * 1000,
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
            retry: 1,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <CacheLifecycle userId={userId} />
      {children}
    </QueryClientProvider>
  );
}

