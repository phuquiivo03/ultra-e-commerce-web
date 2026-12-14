import type { Metadata } from "next";
import { CatalogPage } from "@/components/catalog/catalog-page";
import { searchParams } from "@/lib/catalog/source";
export const metadata: Metadata = {
  title: "Linh kiện điện tử | VOLT Store",
  description: "Khám phá mạch phát triển, cảm biến và module nguồn.",
};
export default async function ProductsPage({
  searchParams: params,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CatalogPage params={searchParams(await params)} />;
}
