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
        <p className="eyebrow eyebrow--light">THẾ GIỚI IoT</p>
        <h2 id="lab-feature-title">
        Kết nối mọi thứ. <em>Không giới hạn ý tưởng.</em>
        </h2>
        <p>Khám phá ESP32, cảm biến và các module kết nối không dây.</p>
      </div>
      <Link className="button button--light" href={categoryHref("iot")}>
      Khám phá IoT <Icon name="arrow-right" size={17} />
      </Link>
    </section>
  );
}
