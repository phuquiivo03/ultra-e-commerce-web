import { invalidateCatalogInventory } from "@/lib/catalog/cache";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { Json } from "@/lib/supabase/database.types";
import { orderContext, getOrderList, orderCapabilities } from "@/lib/admin/orders/queries";
import { parseOrderFilters, uuidPattern } from "@/lib/admin/orders/model";
import {
  p1Errors,
  selectionIds,
  safeOperationError,
} from "@/lib/admin/orders/operations";
import { runOrderBatch } from "@/lib/admin/orders/bulk";
import {
  checkOrigin,
  privateHeaders,
  publicError,
  readJson,
  RequestError,
  rpcError,
} from "@/lib/server/security";

const errors: Record<string, string> = {
  ...p1Errors,
  PAYMENT_TRANSACTION_TIME_INVALID: "Thời điểm giao dịch phải từ lúc đặt hàng đến hiện tại.",
  REPORTED_PAYMENT_REVIEW_REQUIRED: "Khách đã báo chuyển khoản. Cần kiểm tra tài khoản ngân hàng trước khi hủy.",
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng.",
  ORDER_CONFLICT:
    "Đơn hàng vừa thay đổi. Hãy tải lại dữ liệu trước khi tiếp tục.",
  INVALID_TRANSITION:
    "Trạng thái đã thay đổi hoặc thao tác không đúng thứ tự. Hãy tải lại đơn hàng.",
  BANK_PAYMENT_REQUIRED:
    "Cần xác nhận đã nhận đủ tiền chuyển khoản trước khi xử lý.",
  ORDER_NOT_CANCELLABLE:
    "Chỉ có thể hủy đơn chưa thanh toán, chưa giao vận chuyển. Đơn đã thanh toán cần quy trình hoàn tiền chưa được hỗ trợ.",
  LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION:
    "Đơn hàng cũ cần đối soát tồn kho trước khi xử lý.",
  MISSING_VARIANT_MANUAL_RECONCILIATION:
    "Không thể khôi phục tồn kho vì biến thể đã bị xóa. Cần đối soát thủ công.",
  CANCELLATION_REASON_REQUIRED: "Nhập lý do hủy từ 1 đến 1.000 ký tự.",
  INVALID_NOTE: "Ghi chú phải có từ 1 đến 2.000 ký tự.",
  PAYMENT_ALREADY_CONFIRMED:
    "Thanh toán đã được xác nhận. Hãy tải lại để xem chứng từ.",
  ORDER_NOT_PAYABLE: "Không thể xác nhận thanh toán cho đơn đã hủy.",
  COD_REQUIRES_DELIVERY: "Chỉ xác nhận tiền COD sau khi đơn đã giao.",
  PAYMENT_AMOUNT_MISMATCH: "Số tiền thực nhận phải bằng đúng tổng đơn hàng.",
  PAYMENT_REFERENCE_REQUIRED:
    "Nhập mã giao dịch hợp lệ (tối đa 160 ký tự, gồm chữ, số hoặc . _ / -).",
  PAYMENT_VERIFICATION_REQUIRED:
    "Bạn cần xác nhận đã kiểm tra số tiền thực nhận.",
  UNSUPPORTED_PAYMENT_METHOD:
    "Phương thức thanh toán này chưa hỗ trợ xác nhận thủ công.",
};
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const context = await orderContext();
    const body = await readJson(request, 160000);
    if (body.action === "capabilities")
      return NextResponse.json(await orderCapabilities(context), { headers: privateHeaders });
    if (body.action === "store_catalog") {
      const search = body.search ?? "";
      const ids = body.variantIds;
      if (
        typeof search !== "string" || search.length > 120 ||
        (ids !== undefined && (!Array.isArray(ids) || ids.length > 50 ||
          ids.some((id) => typeof id !== "string" || !uuidPattern.test(id))))
      ) throw new RequestError("Tìm kiếm sản phẩm không hợp lệ.");
      const { data, error } = await context.client.rpc("admin_store_order_catalog", {
        p_search: search,
        p_variant_ids: ids as string[] | undefined,
      });
      if (error?.code === "42501") throw new RequestError("Bạn không có quyền tạo đơn tại cửa hàng.", 403);
      if (error) throw new RequestError("Không thể tải tồn kho. Vui lòng thử lại.", 503);
      return NextResponse.json(data, { headers: privateHeaders });
    }
    if (body.action === "create_store") {
      const { data, error } = await context.client.rpc("admin_create_store_order", {
        p_request: body as Json,
      });
      if (error) {
        if (error.code === "42501") throw new RequestError("Bạn không có quyền tạo đơn tại cửa hàng.", 403);
        if (error.message === "INVALID_RECIPIENT")
          throw new RequestError("Kiểm tra họ tên, số điện thoại và email của khách.");
        if (error.message === "IDEMPOTENCY_PAYLOAD_CHANGED")
          throw new RequestError("Đơn đã được gửi với thông tin khác. Kiểm tra danh sách đơn hàng trước khi tạo đơn mới.", 409);
        throw rpcError(error.message, error.code);
      }
      invalidateCatalogInventory();
      revalidatePath("/admin/products");
      revalidatePath("/admin/orders");
      return NextResponse.json({ id: data }, { status: 201, headers: privateHeaders });
    }
    if (body.action === "bulk") {
      if (
        !["confirm", "pack"].includes(String(body.operation)) ||
        body.confirmed !== true ||
        !Array.isArray(body.orders)
      )
        throw new RequestError(
          "Xác nhận thao tác và lựa chọn đơn hàng hợp lệ.",
        );
      try {
        selectionIds(body.orders.map((row) => row?.id));
      } catch {
        throw new RequestError("Chọn từ 1 đến 50 đơn hàng khác nhau.");
      }
      if (
        body.orders.some(
          (row) => !Number.isSafeInteger(row.version) || row.version < 0,
        )
      )
        throw new RequestError("Phiên bản đơn hàng không hợp lệ.");
      const operation = body.operation as "confirm" | "pack";
      for (const permission of [
        `orders.bulk.${operation}`,
        `orders.${operation}`,
      ]) {
        const { data, error } = await context.client.rpc("has_permission", {
          p_permission: permission,
        });
        if (error || !data)
          throw new RequestError(
            "Bạn không có quyền thực hiện thao tác hàng loạt.",
            403,
          );
      }
      const result = await runOrderBatch(body.orders, async (row) => {
        const r = await context.client.rpc("admin_bulk_order_item", {
          p_id: row.id,
          p_version: row.version,
          p_action: operation,
        });
        return { error: r.error };
      });
      revalidatePath("/admin/orders", "layout");
      revalidatePath("/account/orders");
      revalidatePath("/orders/[orderId]", "page");
      return NextResponse.json(result, { headers: privateHeaders });
    }
    if (body.action === "list") {
      if (typeof body.search !== "string" || body.search.length > 160)
        throw new RequestError("Từ khóa tối đa 160 ký tự.");
      const filters = parseOrderFilters(
        body.filters &&
          typeof body.filters === "object" &&
          !Array.isArray(body.filters)
          ? (body.filters as Record<string, unknown>)
          : {},
      );
      return NextResponse.json(
        await getOrderList(context, filters, body.search.trim()),
        { headers: privateHeaders },
      );
    }
    if (typeof body.id !== "string" || !uuidPattern.test(body.id))
      throw new RequestError("Mã đơn hàng không hợp lệ.");
    if (body.action === "packing_submit") {
      const payload = body.payload;
      if (
        !Number.isSafeInteger(body.version) ||
        Number(body.version) < 0 ||
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        !Array.isArray((payload as Record<string, unknown>).checks)
      )
        throw new RequestError("Dữ liệu kiểm hàng không hợp lệ.");
      const checks = (payload as { checks: unknown[] }).checks;
      if (checks.length < 1 || checks.length > 50)
        throw new RequestError("Danh sách kiểm hàng không hợp lệ.");
      const { data, error } = await context.client.rpc(
        "admin_submit_order_packing",
        {
          p_id: body.id,
          p_version: Number(body.version),
          p_checks: checks as Json,
        },
      );
      if (error)
        throw new RequestError(
          safeOperationError(error),
          error.code === "42501" ? 403 : 409,
        );
      revalidatePath("/admin/orders", "layout");
      return NextResponse.json(data, { headers: privateHeaders });
    }
    if (body.action === "email_history") {
      if (
        !Number.isSafeInteger(body.offset) ||
        Number(body.offset) < 0 ||
        Number(body.offset) > 100000
      )
        throw new RequestError("Trang lịch sử không hợp lệ.");
      const { data, error } = await context.client.rpc("admin_order_p1", {
        p_id: body.id,
        p_offset: Number(body.offset),
      });
      if (error)
        throw new RequestError(
          safeOperationError(error),
          error.code === "42501" ? 403 : 409,
        );
      return NextResponse.json(data, { headers: privateHeaders });
    }
    const p1Actions = [
      "check",
      "discrepancy",
      "resolve",
      "packed",
      "reopen",
      "handover",
      "shipment",
      "email_retry",
      "email_resend",
    ];
    if (typeof body.action === "string" && p1Actions.includes(body.action)) {
      if (
        !Number.isSafeInteger(body.version) ||
        Number(body.version) < 0 ||
        !body.payload ||
        typeof body.payload !== "object" ||
        Array.isArray(body.payload)
      )
        throw new RequestError("Dữ liệu không hợp lệ.");
      const { data, error } = await context.client.rpc(
        "admin_order_operations",
        {
          p_id: body.id,
          p_version: Number(body.version),
          p_action: body.action,
          p_payload: body.payload as Json,
        },
      );
      if (error)
        throw new RequestError(
          safeOperationError(error),
          error.code === "42501" ? 403 : 409,
        );
      revalidatePath("/admin/orders", "layout");
      revalidatePath("/account/orders");
      revalidatePath("/orders/[orderId]", "page");
      return NextResponse.json(data, { headers: privateHeaders });
    }
    if (body.action === "history") {
      if (
        !["notes", "activity"].includes(String(body.kind)) ||
        !Number.isSafeInteger(body.offset) ||
        Number(body.offset) < 0 ||
        Number(body.offset) > 1000000
      )
        throw new RequestError("Trang lịch sử không hợp lệ.");
      const { data, error } = await context.client.rpc("admin_order_history", {
        p_id: body.id,
        p_kind: String(body.kind),
        p_offset: Number(body.offset),
      });
      if (error)
        throw new RequestError(
          "Không thể tải lịch sử hoặc bạn không có quyền truy cập.",
          error.code === "42501" ? 403 : 503,
        );
      return NextResponse.json(data, { headers: privateHeaders });
    }
    if (
      typeof body.action !== "string" ||
      ![
        "confirm",
        "pack",
        "ship",
        "complete",
        "cancel",
        "payment",
        "confirm_bank_transfer",
        "note",
      ].includes(body.action)
    )
      throw new RequestError("Thao tác không hợp lệ.");
    if (!Number.isSafeInteger(body.version) || Number(body.version) < 0)
      throw new RequestError("Phiên bản đơn hàng không hợp lệ.");
    const payload = body.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      throw new RequestError("Dữ liệu không hợp lệ.");
    const { data, error } = await context.client.rpc("admin_mutate_order", {
      p_id: body.id,
      p_version: Number(body.version),
      p_action: body.action,
      p_payload: payload as Json,
    });
    if (error) {
      if (error.code === "42501")
        throw new RequestError(
          "Bạn không có quyền thực hiện thao tác này.",
          403,
        );
      if (error.code === "23505")
        throw new RequestError(
          "Mã giao dịch đã được sử dụng hoặc thanh toán đã được xác nhận.",
          409,
        );
      const message = Object.entries(errors).find(
        ([code]) => error.message === code,
      )?.[1];
      throw new RequestError(
        message ?? "Chưa thể xử lý đơn hàng. Hãy tải lại và thử lại.",
        error.code === "P0002" ? 404 : 409,
      );
    }
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${body.id}`);
    revalidatePath("/account/orders");
    revalidatePath("/orders/[orderId]", "page");
    if (body.action === "cancel") {
      invalidateCatalogInventory();
      revalidatePath("/admin/products");
    }
    return NextResponse.json(data, { headers: privateHeaders });
  } catch (error) {
    const result = publicError(error);
    return NextResponse.json(
      { error: result.message },
      { status: result.status, headers: privateHeaders },
    );
  }
}
