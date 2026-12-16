import { requireCustomer } from "@/lib/auth/server";
import { CustomerSourcingDetails } from "@/components/sourcing/request-details";
import { SourcingEmpty } from "@/components/sourcing/shared";
import { customerSourcingDetail } from "@/lib/sourcing/server";
import { shopZaloUrl } from "@/lib/server/support-contact";
import "@/components/sourcing/sourcing.css";
export const dynamic = "force-dynamic";
export default async function AccountSourcingDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireCustomer(`/account/sourcing/${id}`, false);
  const detail = await customerSourcingDetail(id);
  return (
    <main id="main-content" className="sourcing-page">
      <div className="container sourcing-container">
        {detail ? (
          <CustomerSourcingDetails detail={detail} zalo={shopZaloUrl()} />
        ) : (
          <SourcingEmpty />
        )}
      </div>
    </main>
  );
}
