import { ZaloSupportLink } from "@/components/zalo-support-link";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CopyButton } from "@/components/product-detail/copy-button";
import {
  SourcingEmpty,
  SourcingStatusBadge,
} from "@/components/sourcing/shared";
import { SourcingReceiptConfirmed } from "@/components/sourcing/success";
import { requestSummary, sourcingDate } from "@/lib/sourcing/model";
import { customerSourcingDetail } from "@/lib/sourcing/server";
import { shopZaloUrl } from "@/lib/server/support-contact";
export default async function SourcingSuccess({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    detail = await customerSourcingDetail(id);
  if (!detail)
    return (
      <main id="main-content" className="sourcing-page">
        <div className="container sourcing-container">
          <SourcingEmpty />
        </div>
      </main>
    );
  const r = detail.request,
    zalo = shopZaloUrl();
  return (
    <main id="main-content" className="sourcing-page">
      <SourcingReceiptConfirmed />
      <div className="container sourcing-success">
        <span className="sourcing-success__icon">
          <Icon name="check" size={32} />
        </span>
        <p className="sourcing-eyebrow">YÊU CẦU ĐÃ ĐƯỢC LƯU</p>
        <h1>Đã tiếp nhận yêu cầu của bạn!</h1>
        <p className="sourcing-success__description">
          VOLT Store đã nhận được thông tin linh kiện bạn cần. Đội ngũ của chúng
          tôi sẽ kiểm tra và liên hệ với bạn qua Zalo.
        </p>
        <section className="sourcing-receipt">
          <div className="sourcing-receipt__code">
            <span>
              Mã yêu cầu<strong>{r.request_code}</strong>
            </span>
            <CopyButton text={r.request_code} label="Sao chép mã" />
          </div>
          <div>
            <h2>{requestSummary(r)}</h2>
            <dl className="sourcing-data">
              <div>
                <dt>Số lượng</dt>
                <dd>{r.quantity.toLocaleString("vi-VN")}</dd>
              </div>
              <div>
                <dt>Thời điểm gửi</dt>
                <dd>{sourcingDate.format(new Date(r.created_at))}</dd>
              </div>
            </dl>
            <SourcingStatusBadge status={r.status} />
          </div>
        </section>
        <ol className="sourcing-success-steps">
          {[
            "VOLT Store tiếp nhận yêu cầu",
            "Đội ngũ kiểm tra và tìm nguồn hàng",
            "Shop liên hệ qua Zalo để tư vấn",
          ].map((step, i) => (
            <li key={step}>
              <span>{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <div className="sourcing-success-actions">
          <Link
            className="button button--primary"
            href={`/sourcing/requests/${r.id}`}
          >
            Theo dõi yêu cầu <Icon name="arrow-right" size={16} />
          </Link>
          <Link className="sourcing-outline-button" href="/products">
            Tiếp tục mua sắm
          </Link>
        </div>
        <p className="sourcing-field-help">
          Bạn có thể theo dõi yêu cầu bằng trình duyệt đã gửi hoặc tài khoản đã
          đăng nhập khi gửi. Hãy lưu mã yêu cầu để trao đổi với VOLT Store.
        </p>
        {zalo ? (
          <ZaloSupportLink className="text-link" href={zalo} target="_blank" rel="noreferrer">
            Liên hệ VOLT Store <Icon name="arrow-up-right" size={15} />
          </ZaloSupportLink>
        ) : null}
      </div>
    </main>
  );
}
