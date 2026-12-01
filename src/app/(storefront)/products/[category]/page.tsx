import { CatalogPage } from "@/components/catalog/catalog-page";
import { storefrontCategories, searchParams } from "@/lib/catalog/source";
import type { Metadata } from "next";
type Props = {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const c = (await storefrontCategories()).find((c) => c.slug === category);
  return { title: c?.name ?? "Danh mục" };
}
export default async function CategoryPage({
  params,
  searchParams: query,
}: Props) {
  const { category } = await params;
  return <CatalogPage slug={category} params={searchParams(await query)} />;
}
