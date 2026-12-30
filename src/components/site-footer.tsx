import { ZaloSupportLink } from "@/components/zalo-support-link";
import { getFooterEmployeeContacts } from "@/lib/server/employee-contacts";
import { shopZaloUrl } from "@/lib/server/support-contact";
import Image from "next/image";
import Link from "next/link";

const supportLinks = [
  { href: "/huong-dan-mua-hang", label: "Hướng dẫn mua hàng" },
  { href: "/chinh-sach-giao-hang", label: "Chính sách giao hàng" },
  { href: "/doi-tra-bao-hanh", label: "Đổi trả & bảo hành" },
  { href: "/cau-hoi-thuong-gap", label: "Câu hỏi thường gặp" },
];

export async function SiteFooter() {
  const zalo = shopZaloUrl();
  const employees = await getFooterEmployeeContacts();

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
        <div className="footer-links">
          <h2>Hỗ trợ</h2>
          {supportLinks.map(({ href, label }) => (
            <Link href={href} key={href}>
              {label}
            </Link>
          ))}
          {zalo && <ZaloSupportLink href={zalo}>Liên hệ kỹ thuật</ZaloSupportLink>}
        </div>
        {(zalo || employees.length > 0) && (
          <div className="footer-links">
            <h2>Thông tin liên hệ</h2>
            {zalo && <ZaloSupportLink href={zalo}>Zalo hỗ trợ</ZaloSupportLink>}
            {employees.length > 0 && (
              <ul className="footer-employees">
                {employees.map(({ id, name, phone, status }) => (
                  <li key={id}>
                    {status === "online" ? (
                      <a href={`tel:${phone}`}>{name} · {phone}</a>
                    ) : (
                      <span>{name} · {phone}</span>
                    )}
                    <span className={`footer-employees__status footer-employees__status--${status}`}>
                      {status === "online" ? "Online" : "Offline"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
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
          <Link href="/privacy">Chính sách bảo mật</Link>
          <Link href="/terms">Điều khoản sử dụng</Link>
        </div>
      </div>
    </footer>
  );
}
