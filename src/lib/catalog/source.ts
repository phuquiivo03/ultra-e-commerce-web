import "server-only";
import { fixtureMode } from "@/lib/supabase/env";
import {
  getCategories,
  getDetail,
  loadCatalog,
  loadHomeShelves,
} from "./queries";
export async function storefrontCategories() {
  if (fixtureMode())
    return (await import("@/data/catalog/mock-categories")).catalogCategories;
  return getCategories();
}
export async function storefrontCatalog(
  categorySlug: string,
  params: URLSearchParams,
) {
  const categories = await storefrontCategories();
  const category = categories.find((c) => c.slug === categorySlug);
  if (!category) return null;
  if (fixtureMode()) {
    const { productDetailFixtures } =
      await import("@/data/product-detail/fixtures");
    const { productsInCategory } = await import("@/lib/catalog");
    return {
      category,
      categories,
      products: productsInCategory(productDetailFixtures, category.id),
      server: undefined,
    };
  }
  return { category, categories, ...(await loadCatalog(category, params)) };
}
export async function storefrontHome(params: URLSearchParams) {
  const categoriesPromise = storefrontCategories();
  // Keep existing search and brand-filter semantics and fixture behavior.
  if (fixtureMode() || params.size > 0) {
    const [catalog, sensors, categories] = await Promise.all([
      storefrontCatalog("", params),
      storefrontCatalog("sensors", new URLSearchParams()),
      categoriesPromise,
    ]);
    return {
      categories,
      products: catalog?.products ?? [],
      sensorProducts: sensors?.products ?? [],
    };
  }
  const categories = await categoriesPromise;
  const shelves = await loadHomeShelves(
    categories.find((category) => category.slug === ""),
    categories.find((category) => category.slug === "sensors"),
  );
  return { categories, ...shelves };
}
export async function storefrontDetail(slug: string) {
  if (fixtureMode()) {
    const data = await import("@/data/product-detail/fixtures");
    const product = data.getProductDetail(slug);
    if (!product) return null;
    return {
      product,
      related: data.resolveReferences([
        ...(product.relatedSlugs ?? []),
        ...(product.compatibleSlugs ?? []),
      ]),
      category: data.detailCategory(product),
      categories: await storefrontCategories(),
    };
  }
  return getDetail(slug);
}
export function searchParams(
  values: Record<string, string | string[] | undefined>,
) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    for (const x of Array.isArray(v) ? v : v ? [v] : []) params.append(k, x);
  return params;
}
