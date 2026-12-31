import "server-only";
import { paymentReviewAfterHours } from "@/lib/server/payment-config";
import { forbidden, redirect } from "next/navigation";
import {
  AuthorizationError,
  requirePermission,
} from "@/lib/auth/authorization";
import type { Permission } from "@/lib/auth/permissions";
import type { Json } from "@/lib/supabase/database.types";
import { p1Permissions, type OrderOperations } from "./operations";
import {
  type OrderFilters,
  type OrderListResult,
  type OrderDetail,
} from "./model";

export async function orderContext() {
  const context = await requirePermission("admin.access");
  const result = await context.client.rpc("has_permission", {
    p_permission: "orders.read",
  });
  if (result.error)
    throw new Error("Không thể kiểm tra quyền truy cập đơn hàng.");
  if (!result.data) throw new AuthorizationError(403);
  return context;
}
export async function orderPageContext() {
  try {
    return await orderContext();
  } catch (e) {
    if (e instanceof AuthorizationError) {
      if (e.status === 401) redirect("/login?next=%2Fadmin%2Forders");
      forbidden();
    }
    throw e;
  }
}
export async function orderCapabilities(
  context: Awaited<ReturnType<typeof orderContext>>,
) {
  const keys: Permission[] = [
    ...p1Permissions,
    "orders.create_store",
    "orders.confirm",
    "orders.pack",
    "orders.ship",
    "orders.complete",
    "orders.cancel",
    "orders.payment.manage",
    "orders.notes.read",
    "orders.notes.manage",
    "orders.activity.read",
  ];
  const entries = await Promise.all(
    keys.map(async (key) => {
      const result = await context.client.rpc("has_permission", {
        p_permission: key,
      });
      if (result.error)
        throw new Error("Không thể kiểm tra quyền xử lý đơn hàng.");
      return [key, result.data === true] as const;
    }),
  );
  return Object.fromEntries(entries) as Partial<Record<Permission, boolean>>;
}
export async function getOrderList(
  context: Awaited<ReturnType<typeof orderContext>>,
  filters: OrderFilters,
  search = "",
) {
  const { data, error } = await context.client.rpc("admin_order_list", {
    p_filters: JSON.parse(
      JSON.stringify({ ...filters, reviewHours: paymentReviewAfterHours() }),
    ) as Json,
    p_search: search,
  });
  if (error || !data)
    throw new Error(
      "Không thể tải danh sách đơn hàng. Kiểm tra kết nối và trạng thái triển khai dữ liệu.",
    );
  return {
    ...(data as unknown as OrderListResult),
    reviewAfterHours: paymentReviewAfterHours(),
  };
}
export async function getOrderDetail(
  context: Awaited<ReturnType<typeof orderContext>>,
  id: string,
) {
  const { data, error } = await context.client.rpc("admin_order_detail", {
    p_id: id,
  });
  if (error) throw new Error("Không thể tải đơn hàng. Vui lòng thử lại.");
  return data as unknown as OrderDetail | null;
}

export async function getOrderOperations(
  context: Awaited<ReturnType<typeof orderContext>>,
  id: string,
) {
  const { data, error } = await context.client.rpc("admin_order_p1", {
    p_id: id,
  });
  if (error)
    throw new Error(
      "Không thể tải dữ liệu đóng gói và vận chuyển. Vui lòng thử lại.",
    );
  return data as unknown as OrderOperations;
}
