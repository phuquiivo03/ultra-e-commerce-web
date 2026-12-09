import { CustomerSourcingDetails } from "@/components/sourcing/request-details";
import { SourcingEmpty } from "@/components/sourcing/shared";
import { customerSourcingDetail, shopZaloUrl } from "@/lib/sourcing/server";
export default async function SourcingDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const detail = await customerSourcingDetail((await params).id);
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
