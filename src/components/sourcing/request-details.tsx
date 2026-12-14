import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CopyButton } from "@/components/product-detail/copy-button";
import { SourcingGallery } from "./gallery";
import {
  SourcingStatusBadge,
  SourcingSupport,
  SourcingTimeline,
} from "./shared";
import {
  requestSummary,
  sourcingDate,
  type SourcingDetail,
} from "@/lib/sourcing/model";
import { currency } from "@/lib/format";

export function SourcingInformation({ detail }: { detail: SourcingDetail }) {
  const r = detail.request;
  return (
    <>
      <section className="sourcing-detail-panel">
        <div className="sourcing-panel-heading">
          <span>
            <Icon name="cpu" size={20} />
          </span>
          <h2>Thông tin linh kiện</h2>
        </div>
        <h3 className="sourcing-component-name">{requestSummary(r)}</h3>
        {r.description ? (
          <p className="sourcing-preserve">{r.description}</p>
        ) : null}
        {r.images.length ? (
          <>
            <h3 className="sourcing-subtitle">
              Ảnh tham khảo <span>({r.images.length})</span>
            </h3>
            <SourcingGallery images={r.images} />
          </>
        ) : null}
        {r.reference_url ? (
          <a
            className="sourcing-reference"
            href={r.reference_url}
            target="_blank"
            rel="noreferrer nofollow"
          >
            Xem link sản phẩm tham khảo <Icon name="arrow-up-right" size={15} />
            <small>{r.reference_url}</small>
          </a>
        ) : null}
      </section>
      <section className="sourcing-detail-panel">
        <h2>Nhu cầu mua hàng</h2>
        <dl className="sourcing-data">
          <div>
            <dt>Số lượng dự kiến</dt>
            <dd>{r.quantity.toLocaleString("vi-VN")}</dd>
          </div>
          <div>
            <dt>Tổng ngân sách dự kiến</dt>
            <dd>
              {r.estimated_budget === null
                ? "Chưa cung cấp"
                : currency.format(r.estimated_budget)}
            </dd>
          </div>
        </dl>
        {r.additional_requirements ? (
          <>
            <h3 className="sourcing-subtitle">Yêu cầu bổ sung</h3>
            <p className="sourcing-preserve">{r.additional_requirements}</p>
          </>
        ) : null}
        <p className="sourcing-field-help">
          Ngân sách và số lượng phục vụ tư vấn. Đây chưa phải đơn hàng hoặc giá
          thỏa thuận.
        </p>
      </section>
    </>
  );
}
export function SourcingContact({
  detail,
  copy = false,
}: {
  detail: SourcingDetail;
  copy?: boolean;
}) {
  const r = detail.request;
  const message = `Xin chào ${r.customer_name}, mình là nhân viên VOLT Store. Shop đã nhận được yêu cầu ${r.request_code} về linh kiện ${requestSummary(r)}. Mình liên hệ để trao đổi thêm thông tin và hỗ trợ bạn tìm sản phẩm phù hợp.`;
  return (
    <section className="sourcing-detail-panel">
      <h2>Thông tin liên hệ</h2>
      <dl className="sourcing-contact">
        <div>
          <dt>Họ và tên</dt>
          <dd>{r.customer_name}</dd>
        </div>
        <div>
          <dt>Số điện thoại sử dụng Zalo</dt>
          <dd>
            {r.customer_phone}
            {copy ? (
              <CopyButton text={r.customer_phone} label="Sao chép số" />
            ) : null}
          </dd>
        </div>
        {r.customer_email ? (
          <div>
            <dt>Email</dt>
            <dd>
              {r.customer_email}
              {copy ? (
                <CopyButton text={r.customer_email} label="Sao chép email" />
              ) : null}
            </dd>
          </div>
        ) : null}
      </dl>
      {copy ? (
        <div className="sourcing-zalo-actions">
          <CopyButton
            text={r.customer_phone}
            label="Liên hệ qua Zalo · sao chép số"
          />
          <CopyButton text={message} label="Sao chép lời nhắn Zalo" />
          <p className="sourcing-field-help">
            Sao chép số điện thoại và tìm trong Zalo để liên hệ. Ghi nhận tư vấn
            sau khi đã trao đổi với khách.
          </p>
        </div>
      ) : null}
    </section>
  );
}
export function CustomerSourcingDetails({
  detail,
  zalo,
}: {
  detail: SourcingDetail;
  zalo: string | null;
}) {
  const r = detail.request;
  return (
    <>
      <header className="sourcing-detail-heading">
        <div>
          <Link className="sourcing-back" href="/account/sourcing">
            ← Yêu cầu của tôi
          </Link>
          <p className="sourcing-eyebrow">YÊU CẦU TÌM LINH KIỆN</p>
          <h1>
            {r.request_code}{" "}
            <CopyButton text={r.request_code} label="Sao chép mã" />
          </h1>
          <p>Đã gửi {sourcingDate.format(new Date(r.created_at))}</p>
        </div>
        <SourcingStatusBadge status={r.status} />
      </header>
      <div className="sourcing-layout">
        <div className="sourcing-detail-stack">
          <SourcingInformation detail={detail} />
          <section className="sourcing-detail-panel">
            <h2>Tiến độ hỗ trợ</h2>
            <SourcingTimeline activity={detail.activity} />
            {detail.historyTotal > detail.activity.length ? (
              <p className="sourcing-field-help">
                Hiển thị {detail.activity.length} cập nhật gần nhất.
              </p>
            ) : null}
          </section>
        </div>
        <aside className="sourcing-detail-stack">
          <SourcingContact detail={detail} />
          <SourcingSupport zalo={zalo} />
        </aside>
      </div>
    </>
  );
}
