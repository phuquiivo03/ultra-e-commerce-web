import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { categoryHref } from "@/data/storefront";

export function TechnicalGuides() {
  return (
    <section
      aria-labelledby="guides-title"
      className="section section--guides container"
      id="goc-maker"
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow eyebrow--accent">GÓC MAKER</p>
          <h2 id="guides-title">
            Hiểu linh kiện. <span>Tự tay chế tạo.</span>
          </h2>
        </div>
        <Icon name="book-open" size={26} />
      </div>
      <div className="guide-grid" id="review">
        <details className="guide-card">
          <summary>
            <span className="eyebrow">01 · MẠCH PHÁT TRIỂN</span>
            <h3>Bắt đầu với ESP32</h3>
            <span className="text-link">
              Đọc hướng dẫn <Icon name="chevron-down" size={16} />
            </span>
          </summary>
          <div className="guide-card__body">
            <p>
              Xác định đúng phiên bản ESP32 trước khi chọn board trong môi
              trường lập trình. Dùng cáp USB có truyền dữ liệu, kiểm tra chân
              nguồn và sơ đồ chân của board trước khi kết nối.
            </p>
            <Link className="text-link" href={categoryHref("Mạch & Module")}>
              Chọn mạch phát triển <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </details>
        <details className="guide-card">
          <summary>
            <span className="eyebrow">02 · CẢM BIẾN</span>
            <h3>Kiểm tra trước khi nối mạch</h3>
            <span className="text-link">
              Đọc hướng dẫn <Icon name="chevron-down" size={16} />
            </span>
          </summary>
          <div className="guide-card__body">
            <p>
              Đối chiếu điện áp cấp nguồn, mức logic và giao tiếp của cảm biến
              với tài liệu của nhà sản xuất. Ngắt nguồn khi đấu dây, nối GND
              chung và kiểm tra lại thứ tự chân.
            </p>
            <Link className="text-link" href={categoryHref("Cảm biến")}>
              Khám phá cảm biến <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </details>
        <details className="guide-card">
          <summary>
            <span className="eyebrow">03 · DỤNG CỤ</span>
            <h3>Chọn dụng cụ cho bàn maker</h3>
            <span className="text-link">
              Đọc hướng dẫn <Icon name="chevron-down" size={16} />
            </span>
          </summary>
          <div className="guide-card__body">
            <p>
              Bắt đầu với đồng hồ đo, dây nối và dụng cụ phù hợp với dự án. Chọn
              đúng chế độ đo; khi hàn, làm việc ở nơi thông thoáng và đặt mỏ hàn
              trên giá chịu nhiệt.
            </p>
            <Link className="text-link" href={categoryHref("Dụng cụ")}>
              Xem dụng cụ điện tử <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </details>
      </div>
    </section>
  );
}
