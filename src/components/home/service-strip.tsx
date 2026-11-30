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
    description: "028 6670 4455",
    icon: "headphones" as const,
    href: "tel:02866704455",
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
      {promises.map((promise) => (
        <a className="service-promise" href={promise.href} key={promise.title}>
          <span className="service-promise__icon">
            <Icon name={promise.icon} size={20} />
          </span>
          <span>
            <strong>{promise.title}</strong>
            <small>{promise.description}</small>
          </span>
        </a>
      ))}
    </section>
  );
}
