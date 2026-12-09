import { notFound } from "next/navigation";
import { AdminSourcingDetail } from "@/components/admin/sourcing/request-detail";
import {
  sourcingAdminContext,
  sourcingAdminDetail,
} from "@/lib/sourcing/server";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [ctx, { id }] = await Promise.all([sourcingAdminContext(true), params]);
  const detail = await sourcingAdminDetail(ctx, id);
  if (!detail) notFound();
  return (
    <AdminSourcingDetail
      key={`${id}:${detail.request.version}`}
      initial={detail}
      actor={ctx.user.id}
    />
  );
}
