import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { StoreOrderForm } from "@/components/admin/orders/store-order-form";
import { orderPageContext } from "@/lib/admin/orders/queries";
import "../orders.css";

export const metadata: Metadata = {
  title: "Tạo đơn tại cửa hàng | VOLT Store",
  robots: { index: false, follow: false },
};

export default async function NewStoreOrderPage() {
  const { client } = await orderPageContext();
  const { data, error } = await client.rpc("has_permission", {
    p_permission: "orders.create_store",
  });
  if (error) throw new Error("Không thể kiểm tra quyền tạo đơn tại cửa hàng.");
  if (!data) forbidden();
  return <StoreOrderForm />;
}
