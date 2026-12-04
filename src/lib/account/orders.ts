import "server-only";
import { redirect } from "next/navigation";
import { requireCustomer } from "@/lib/auth/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { orderStatuses, ordersPath, type OrderStatus } from "@/lib/orders";

const pageSize = 5;

export async function customerOrders(input: {
  status: string;
  q: string;
  page: number;
}) {
  const customer = await requireCustomer(ordersPath(input), false);
  const client = await createServerSupabase();
  const countsPromise = Promise.all(
    orderStatuses.map(async (status) => {
      const { count, error } = await client
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", customer.user.id)
        .eq("status", status);
      if (error)
        throw new Error("Không thể tải danh sách đơn hàng. Vui lòng thử lại.");
      return [status, count ?? 0] as const;
    }),
  );

  // The empty embed lets a product-name match include its parent order while
  // preserving the complete item snapshots in the separate order_items embed.
  let query = client
    .from("orders")
    .select(
      `
    id,lookup_code,created_at,status,payment_method,payment_status,total,
    order_items(id,product_id,variant_id,product_name,variant_name,quantity,price),
    matching_items:order_items()
  `,
      { count: "exact" },
    )
    .eq("user_id", customer.user.id);
  if (input.status !== "all") query = query.eq("status", input.status);
  const search = input.q.replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
  if (input.q && !search) query = query.eq("lookup_code", "");
  if (search) {
    query = query
      .ilike("matching_items.product_name", `%${search}%`)
      .or(`lookup_code.ilike.%${search}%,matching_items.not.is.null`);
  }
  const [result, countEntries] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range((input.page - 1) * pageSize, input.page * pageSize - 1),
    countsPromise,
  ]);
  if (result.status === 416 && input.page > 1)
    redirect(ordersPath({ ...input, page: 1 }));
  if (result.error)
    throw new Error("Không thể tải danh sách đơn hàng. Vui lòng thử lại.");

  const orders = result.data ?? [];
  const productIds = [
    ...new Set(
      orders.flatMap((order) =>
        order.order_items.flatMap((item) =>
          item.product_id ? [item.product_id] : [],
        ),
      ),
    ),
  ];
  const images: Record<string, string> = {};
  if (productIds.length) {
    const { data } = await client
      .from("product_images")
      .select("product_id,variant_id,url")
      .in("product_id", productIds)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });
    for (const image of data ?? []) {
      if (image.variant_id) images[image.variant_id] ??= image.url;
      if (!image.variant_id) images[image.product_id] ??= image.url;
    }
  }
  const counts = Object.fromEntries(countEntries) as Record<
    OrderStatus,
    number
  >;
  return {
    customer,
    orders,
    images,
    counts,
    pageSize,
    total: countEntries.reduce((sum, [, count]) => sum + count, 0),
    matched: result.count ?? 0,
  };
}
