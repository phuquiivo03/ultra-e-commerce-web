import { ZaloSupportLink } from "@/components/zalo-support-link";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import {
  sourcingDate,
  statusLabels,
  type SourcingActivity,
  type SourcingStatus,
} from "@/lib/sourcing/model";

export function SourcingStatusBadge({ status }: { status: SourcingStatus }) {
  return (
    <span className={`sourcing-status sourcing-status--${status}`}>
      <span aria-hidden="true" />
      {statusLabels[status]}
    </span>
  );
}
export function SourcingProcess({ compact = false }: { compact?: boolean }) {
  return (
    <ol
      className={`sourcing-process${compact ? " sourcing-process--compact" : ""}`}
    >
      {[
        ["Gửi yêu cầu", "Cung cấp thông tin linh kiện bạn đang cần."],
        [
          "Tìm nguồn hàng",
          "VOLT Store kiểm tra thông tin và tìm sản phẩm phù hợp.",
        ],
        [
          "Tư vấn qua Zalo",
          "Trao đổi thông số, giá dự kiến và khả năng cung cấp.",
        ],
        [
          "Quyết định mua hàng",
          "Bạn lựa chọn sau khi đã nhận được thông tin tư vấn.",
        ],
      ].map(([title, desc], i) => (
        <li key={title}>
          <span className="sourcing-process__number" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <div>
            <strong>{title}</strong>
            <p>{desc}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
export function SourcingSupport({ zalo }: { zalo: string | null }) {
  return (
    <section className="sourcing-support">
      <span className="sourcing-support__icon">
        <Icon name="headphones" size={23} />
      </span>
      <h3>Cần hỗ trợ thêm?</h3>
      <p>Trao đổi trực tiếp với đội ngũ VOLT Store qua Zalo.</p>
      {zalo ? (
        <ZaloSupportLink
          className="sourcing-outline-button"
          href={zalo}
          target="_blank"
          rel="noreferrer"
        >
          Liên hệ Zalo <Icon name="arrow-up-right" size={15} />
        </ZaloSupportLink>
      ) : (
        <p>Vui lòng gửi yêu cầu để đội ngũ liên hệ với bạn.</p>
      )}
    </section>
  );
}
export function SourcingTimeline({
  activity,
  internal = false,
}: {
  activity: SourcingActivity[];
  internal?: boolean;
}) {
  const labels: Record<string, string> = {
    submitted: "Đã tiếp nhận yêu cầu",
    assigned: "Cập nhật người phụ trách",
    note_added: "Đã thêm ghi chú nội bộ",
    consultation: "Đã ghi nhận tư vấn",
    status_changed: "Cập nhật trạng thái",
  };
  return (
    <ol className="sourcing-timeline">
      {activity.map((event) => (
        <li key={event.id}>
          <span className="sourcing-timeline__dot" aria-hidden="true" />
          <div>
            <strong>
              {event.event_type === "status_changed" && event.new_status
                ? statusLabels[event.new_status]
                : (labels[event.event_type] ?? "Cập nhật yêu cầu")}
            </strong>
            {internal && event.previous_status && event.new_status ? (
              <p>
                {statusLabels[event.previous_status]} →{" "}
                {statusLabels[event.new_status]}
              </p>
            ) : null}
            {internal && event.metadata?.reason ? (
              <p className="sourcing-preserve">{event.metadata.reason}</p>
            ) : null}
            <small>
              {internal && event.actor_name ? `${event.actor_name} · ` : ""}
              <time dateTime={event.created_at}>
                {sourcingDate.format(new Date(event.created_at))}
              </time>
            </small>
          </div>
        </li>
      ))}
    </ol>
  );
}
export function SourcingEmpty({ account = false }: { account?: boolean }) {
  return (
    <div className="sourcing-empty">
      <span>
        <Icon name="cpu" size={30} />
      </span>
      <h2>
        {account
          ? "Bạn chưa có yêu cầu tìm linh kiện"
          : "Không tìm thấy yêu cầu"}
      </h2>
      <p>
        {account
          ? "Nếu không tìm thấy sản phẩm phù hợp, hãy để VOLT Store hỗ trợ bạn."
          : "Yêu cầu chỉ hiển thị với tài khoản hoặc trình duyệt đã gửi. Phiên truy cập có thể đã hết hạn."}
      </p>
      <Link className="button button--primary" href="/sourcing">
        {account ? "Gửi yêu cầu đầu tiên" : "Gửi yêu cầu tìm linh kiện"}
        <Icon name="arrow-right" size={16} />
      </Link>
    </div>
  );
}
