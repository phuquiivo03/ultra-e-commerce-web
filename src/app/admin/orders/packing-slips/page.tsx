import { orderDocumentPage } from "@/lib/admin/orders/documents";
import "../orders.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  return orderDocumentPage(
    ((await searchParams).ids ?? "").split(","),
    "packing",
  );
}
