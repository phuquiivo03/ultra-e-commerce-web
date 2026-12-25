import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { publicSupabaseEnv } from "@/lib/supabase/env";

const catalogTag = "public-catalog";
const inventoryTag = "public-catalog-inventory";
const categoriesTag = "public-catalog-categories";

export function cachePublicCatalog<Args extends unknown[], Result>(
  read: (...args: Args) => Promise<Result>,
  key: string,
  { revalidate = 300, tags = [catalogTag], inventory = false } = {},
) {
  return (...args: Args): Promise<Result> => {
    const { url, key: publicKey } = publicSupabaseEnv();
    return unstable_cache(
      read,
      [key, url, publicKey, process.env.MACHMO_ENV ?? ""],
      { tags: inventory ? [...tags, inventoryTag] : tags, revalidate },
    )(...args);
  };
}

export function invalidatePublicCatalog() {
  revalidateTag(catalogTag, { expire: 0 });
}

export function cacheCatalogCategories<Result>(read: () => Promise<Result>) {
  return cachePublicCatalog(read, "catalog-categories-v1", {
    tags: [categoriesTag],
    revalidate: 86400,
  });
}

export function invalidateCatalogCategories() {
  revalidateTag(categoriesTag, { expire: 0 });
  invalidatePublicCatalog();
}

export function invalidateCatalogInventory() {
  revalidateTag(inventoryTag, "max");
}
