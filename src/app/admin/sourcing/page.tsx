import { AdminSourcingList } from "@/components/admin/sourcing/request-list";
import { parseSourcingFilters } from "@/lib/sourcing/model";
import { sourcingAdminContext, sourcingAdminList } from "@/lib/sourcing/server";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [ctx, params] = await Promise.all([
    sourcingAdminContext(true),
    searchParams,
  ]);
  const filters = parseSourcingFilters(params);
  const [initial, images] = await Promise.all([
    sourcingAdminList(ctx, filters),
    ctx.client.rpc("has_permission", { p_permission: "sourcing.images.read" }),
  ]);
  return (
    <AdminSourcingList
      initial={initial}
      filters={filters}
      canReadImages={images.data === true}
    />
  );
}
