import { orderDocumentPage } from "@/lib/admin/orders/documents";
import "../../orders.css";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return orderDocumentPage([(await params).id], "packing");
}
