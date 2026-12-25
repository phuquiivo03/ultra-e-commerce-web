import { notFound } from "next/navigation";
import { CatalogPage } from "@/components/catalog/catalog-page";
import { HomePage } from "@/components/home/home-page";
import { searchParams } from "@/lib/catalog/source";
import { metadata as productsMetadata } from "../../products/page";
import { generateMetadata as categoryMetadata } from "../../products/[category]/page";
import "../../products/catalog.css";

type Props = {
  params: Promise<{ segments?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props) {
  const [section, category] = (await params).segments ?? [];
  if (section !== "products") return {};
  return category
    ? categoryMetadata({ params: Promise.resolve({ category }) })
    : productsMetadata;
}

export default async function FilteredStorefront({ params, searchParams: query }: Props) {
  const [section, category, extra] = (await params).segments ?? [];
  const values = await query;
  if (!section) return <HomePage params={values} />;
  if (section !== "products" || extra) notFound();
  return <CatalogPage slug={category} params={searchParams(values)} />;
}
