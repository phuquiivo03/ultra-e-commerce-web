import { AdminSourcingList } from "@/components/admin/sourcing/request-list";
import { parseSourcingFilters } from "@/lib/sourcing/model";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseSourcingFilters(await searchParams);
  return (
    <AdminSourcingList
      initial={{ requests: [], total: 0 }}
      filters={filters}
      canReadImages={false}
    />
  );
}
