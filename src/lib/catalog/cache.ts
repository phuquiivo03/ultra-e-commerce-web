import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { publicSupabaseEnv } from "@/lib/supabase/env";

const catalogTag = "public-catalog";

export function cachePublicCatalog<Args extends unknown[], Result>(
  read: (...args: Args) => Promise<Result>,
  key: string,
) {
  return (...args: Args): Promise<Result> => {
    const { url, key: publicKey } = publicSupabaseEnv();
    return unstable_cache(
      read,
      [key, url, publicKey, process.env.MACHMO_ENV ?? ""],
      { tags: [catalogTag], revalidate: 86400 },
    )(...args);
  };
}

export function invalidatePublicCatalog() {
  revalidateTag(catalogTag, { expire: 0 });
}
