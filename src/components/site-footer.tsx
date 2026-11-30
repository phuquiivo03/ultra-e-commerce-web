import { Icon } from "@/components/ui/icon";

const footerGroups = [
  {
    title: "Khám phá",
    links: [
      "Sản phẩm mới",
      "Mạch phát triển",
      "Cảm biến",
      "Robot & STEM",
      "Thiết bị đo",
    ],
  },
  {
    title: "Hỗ trợ",
    links: [
      "Hướng dẫn mua hàng",
      "Chính sách giao hàng",
      "Đổi trả & bảo hành",
      "Câu hỏi thường gặp",
      "Liên hệ kỹ thuật",
    ],
  },
  {
    title: "Về Mạch Ultra",
    links: [
      "Câu chuyện của chúng tôi",
      "Góc Maker",
      "Đối tác thương hiệu",
      "Tuyển dụng",
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer" id="footer">
      <div className="container site-footer__main">
        <div className="site-footer__about">
          <a className="brand brand--footer" href="#top">
            <span className="brand__mark">
              <Icon name="cpu" size={25} strokeWidth={1.7} />
            </span>
            <span className="brand__copy">
              <strong>
                Mạch<span>Ultra</span>
              </strong>
              <small>LINH KIỆN & ROBOTICS</small>
            </span>
          </a>
          <p>
            Một nơi dành cho những người thích mày mò, kết nối và tạo ra điều
            mới từ những mạch điện nhỏ.
          </p>
          <a className="footer-contact" href="mailto:dienpromax@no1.ultra">
            <Icon name="headphones" size={18} /> linkkienpromax@no1.ultra
          </a>
          <a className="footer-contact" href="tel:0868686868">
            <Icon name="map-pin" size={18} /> TP. Hồ Chí Minh, Việt Nam
          </a>
        </div>
        {footerGroups.map((group) => (
          <div className="footer-links" key={group.title}>
            <h2>{group.title}</h2>
            {group.links.map((link) => (
              <a href="#san-pham-moi" key={link}>
                {link}
              </a>
            ))}
          </div>
        ))}
        <div className="site-footer__social">
          <h2>Theo dõi hành trình</h2>
          <p>Chia sẻ dự án và khám phá cảm hứng mới cùng cộng đồng Mạch Mở.</p>
          <div className="social-links">
            <a href="#goc-maker" aria-label="ig · Instagram">
              ig
            </a>
            <a href="#goc-maker" aria-label="Facebook">
              f
            </a>
            <a href="#goc-maker" aria-label="YouTube">
              ▶
            </a>
          </div>
        </div>
      </div>
      <div className="container site-footer__bottom">
        <p>© 2026 Mạch Ultra. Dành cho những f**king shit ideas.</p>
        <div>
          <a href="#footer">Chính sách bảo mật</a>
          <a href="#footer">Điều khoản sử dụng</a>
          <span>
            Thiết kế cho maker <Icon name="sparkles" size={13} />
          </span>
        </div>
      </div>
    </footer>
  );
}
