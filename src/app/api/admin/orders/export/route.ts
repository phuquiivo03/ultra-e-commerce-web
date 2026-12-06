import { paymentReviewAfterHours } from "@/lib/server/payment-config";
import { orderContext } from "@/lib/admin/orders/queries";
import {
  createOrderWorkbook,
  type ExportData,
} from "@/lib/admin/orders/export";
import { parseOrderFilters } from "@/lib/admin/orders/model";
import {
  safeOperationError,
  selectionIds,
} from "@/lib/admin/orders/operations";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  readJson,
  RequestError,
} from "@/lib/server/security";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const context = await orderContext();
    const body = await readJson(request);
    if (!["selected", "filtered"].includes(String(body.scope)))
      throw new RequestError("Chọn phạm vi xuất dữ liệu.");
    let ids: string[] | undefined;
    if (body.scope === "selected") {
      try {
        ids = selectionIds(body.ids, 100);
      } catch {
        throw new RequestError(
          "Chọn từ 1 đến 100 đơn hàng trên trang hiện tại.",
        );
      }
    }
    if (typeof body.search !== "string" || body.search.length > 160)
      throw new RequestError("Tìm kiếm không hợp lệ.");
    const maxOrders = Math.min(
      5000,
      Math.max(1, Number(process.env.MACHMO_EXPORT_MAX_ORDERS) || 5000),
    );
    const maxItems = Math.min(
      50000,
      Math.max(1, Number(process.env.MACHMO_EXPORT_MAX_ITEMS) || 20000),
    );
    const { data, error } = await context.client.rpc("admin_order_export", {
      // SQL NULL selects filtered scope; Supabase serializes null for nullable arrays.
      p_ids: ids ?? (null as unknown as string[]),
      p_filters: JSON.parse(
        JSON.stringify({
          ...parseOrderFilters((body.filters as Record<string, unknown>) ?? {}),
          reviewHours: paymentReviewAfterHours(),
        }),
      ),
      p_search: body.search.trim(),
      p_max_orders: maxOrders,
      p_max_items: maxItems,
    });
    if (error)
      throw new RequestError(
        safeOperationError(error),
        error.code === "42501" ? 403 : 409,
      );
    const workbook = await createOrderWorkbook(data as unknown as ExportData);
    return new Response(new Uint8Array(workbook), {
      headers: {
        ...privateHeaders,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="don-hang.xlsx"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const result = publicError(error);
    return Response.json(
      { error: result.message },
      { status: result.status, headers: privateHeaders },
    );
  }
}
