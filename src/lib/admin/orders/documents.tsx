import Link from "next/link";
import "server-only";
import { forbidden, notFound } from "next/navigation";
import { orderPageContext } from "./queries";
import { selectionIds, type DocumentOrder } from "./operations";
import { OrderDocuments } from "@/components/admin/orders/order-documents";

export async function orderDocumentPage(
  ids: string[],
  kind: "order" | "packing" | "picking",
) {
  const context = await orderPageContext();
  try {
    selectionIds(ids);
  } catch {
    notFound();
  }
  const { data, error } = await context.client.rpc("admin_order_documents", {
    p_ids: ids,
    p_kind: kind,
  });
  if (error?.code === "42501") forbidden();
  if (error || !data)
    return (
      <div className="admin-card oms-panel">
        <h1>Không thể tạo tài liệu</h1>
        <p role="alert">
          Lựa chọn không hợp lệ hoặc trạng thái đơn hàng đã thay đổi. Phiếu lấy
          hàng chỉ nhận đơn đã xác nhận hoặc đang đóng gói.
        </p>
        <Link prefetch={false} href="/admin/orders">
          Quay lại đơn hàng
        </Link>
      </div>
    );
  const print = await context.client.rpc("has_permission", {
    p_permission: "orders.print",
  });
  return (
    <OrderDocuments
      orders={data as unknown as DocumentOrder[]}
      kind={kind}
      canPrint={print.data === true}
    />
  );
}
