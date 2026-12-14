import { Icon } from "@/components/ui/icon";
import Image from "next/image";

const footerGroups = [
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
    title: "Thông tin liên hệ",
    links: [
      "Địa chỉ: Lê Thị Kỉnh, Nhà Bè, TP.HCM",
      "Hotline: 086868686",
      "Zalo hỗ trợ: link...",
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer" id="footer">
      <div className="container site-footer__main">
        <div className="site-footer__about">
          <a className="brand brand--footer" href="#top">
            <Image src={"/logo.svg"}  alt="logo" width={120} height={80}/>
          </a>
          <p>
            Nơi chuyên cung cấp bo mạch lập trình, máy tính nhúng, mô-đun, cảm biến, linh kiện điện tử và thiết bị robot cho các dự án học tập, nghiên cứu và tự chế tạo.
          </p>
          {/* <a className="footer-contact" href="mailto:dienpromax@no1.ultra">
            <Icon name="headphones" size={18} /> linkkienpromax@no1.ultra
          </a>
          <a className="footer-contact" href="tel:0868686868">
            <Icon name="map-pin" size={18} /> TP. Hồ Chí Minh, Việt Nam
          </a> */}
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
        {/* <div className="site-footer__social">
          <h2>Theo dõi hành trình</h2>
          <p>Chia sẻ dự án và khám phá cảm hứng mới cùng cộng đồng VOLT Store.</p>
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
        </div> */}
      </div>
      <div className="container site-footer__bottom">
        <p>© 2026 VOLT Store - Vietnam Open  Lab & Tech</p>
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
