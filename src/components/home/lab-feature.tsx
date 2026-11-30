import { Icon } from "@/components/ui/icon";
import { categoryHref } from "@/data/storefront";
import Link from "next/link";

export function LabFeature() {
  return (
    <section
      aria-labelledby="lab-feature-title"
      className="lab-feature container"
    >
      <div className="lab-feature__copy">
        <p className="eyebrow eyebrow--light">GÓC THỰC HÀNH</p>
        <h2 id="lab-feature-title">
          Một bàn làm việc. <em>Nhiều khả năng hơn.</em>
        </h2>
        <p>Thiết bị đo, trạm hàn và dụng cụ cho góc sáng tạo của bạn.</p>
      </div>
      <Link className="button button--light" href={categoryHref("Dụng cụ")}>
        Chọn dụng cụ <Icon name="arrow-right" size={17} />
      </Link>
    </section>
  );
}
