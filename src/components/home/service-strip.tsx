import { ShopZaloSupportLink } from "@/components/zalo-support-link";
import { Icon } from "@/components/ui/icon";

const promises = [
  {
    title: "Tìm đúng linh kiện",
    description: "Tra theo mã & thông số",
    icon: "search" as const,
    href: "#site-search",
  },
  {
    title: "Hỗ trợ kỹ thuật",
    description: "Liên hệ qua Zalo",
    icon: "headphones" as const,
  },
  {
    title: "Chọn theo dự án",
    description: "Mạch, cảm biến, robotics",
    icon: "cpu" as const,
    href: "#danh-muc",
  },
  {
    title: "Góc kiến thức",
    description: "Cùng học, cùng chế tạo",
    icon: "book-open" as const,
    href: "#goc-maker",
  },
];

export function ServiceStrip() {
  return (
    <section
      aria-label="Tiện ích mua sắm và hỗ trợ"
      className="service-strip container"
    >
      {promises.map((promise) => {
        const content = (
          <>
            <span className="service-promise__icon">
              <Icon name={promise.icon} size={20} />
            </span>
            <span>
              <strong>{promise.title}</strong>
              <small>{promise.description}</small>
            </span>
          </>
        );
        return promise.href ? (
          <a className="service-promise" href={promise.href} key={promise.title}>
            {content}
          </a>
        ) : (
          <ShopZaloSupportLink className="service-promise" key={promise.title}>
            {content}
          </ShopZaloSupportLink>
        );
      })}
    </section>
  );
}
