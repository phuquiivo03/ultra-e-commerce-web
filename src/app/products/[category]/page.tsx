import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogPage } from "@/components/catalog/catalog-page";
import {
  catalogCategories,
  getCatalogCategory,
} from "@/data/catalog/mock-categories";

type Props = { params: Promise<{ category: string }> };
export function generateStaticParams() {
  return catalogCategories
    .filter((category) => category.slug)
    .map((category) => ({ category: category.slug }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = getCatalogCategory((await params).category);
  return {
    title: `${category?.name ?? "Danh mục"} | Mạch Mở`,
    description: category?.description,
  };
}
export default async function CategoryPage({ params }: Props) {
  const category = getCatalogCategory((await params).category);
  if (!category) notFound();
  return <CatalogPage category={category} />;
}
