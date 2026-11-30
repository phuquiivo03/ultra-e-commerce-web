import { Icon } from "@/components/ui/icon";
import { HeaderActions } from "@/components/storefront-interactions";
import { CategoryNavigation } from "@/components/category-navigation";
import Form from "next/form";
import { getCategoryTree } from "@/data/category-tree";

const primaryLinks = [
  { label: "Trang chủ", href: "#top" },
  { label: "Sản phẩm", href: "#danh-muc" },
  { label: "Dự án & Review", href: "#goc-maker" },
  { label: "Thương hiệu", href: "#thuong-hieu" },
];

export function SiteHeader() {
  return (
    <header className="site-header" id="top">
      <div className="utility-bar">
        <div className="container utility-bar__inner">
          <p>
            <span className="utility-bar__dot" />
            Linh kiện cho dự án của bạn
            <span className="utility-bar__extra">
              {" "}
              · Hỗ trợ kỹ thuật: 0868686868
            </span>
          </p>
          <div className="utility-bar__links">
            <a href="#footer">Trợ giúp</a>
            <a href="#footer">Theo dõi đơn hàng</a>
            <a href="#footer">Đăng nhập</a>
          </div>
        </div>
      </div>

      <div className="container masthead">
        <a className="brand" href="#top">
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

        <Form className="search-form" action="/#san-pham-moi" role="search">
          <label className="visually-hidden" htmlFor="site-search">
            Tìm sản phẩm
          </label>
          <Icon name="search" size={19} />
          <input
            autoComplete="off"
            id="site-search"
            name="q"
            placeholder="Tìm linh kiện, mã IC, SKU..."
            type="search"
          />
          <button aria-label="Tìm kiếm" type="submit">
            Tìm kiếm
          </button>
        </Form>

        <a className="masthead__contact" href="tel:02866704455">
          <span className="masthead__contact-icon">
            <Icon name="headphones" size={19} />
          </span>
          <span>
            <small>Cần tư vấn kỹ thuật?</small>
            <strong>0868686868</strong>
          </span>
        </a>

        <HeaderActions />
      </div>

      <div className="main-navigation">
        <div className="container main-navigation__inner">
          <CategoryNavigation categories={getCategoryTree()} />
          <nav aria-label="Điều hướng chính" className="main-navigation__links">
            {primaryLinks.map((link) => (
              <a
                aria-current={link.href === "#top" ? "page" : undefined}
                href={link.href}
                key={link.label}
              >
                {link.label}
              </a>
            ))}
            <a className="main-navigation__sale" href="#san-pham-moi">
              <Icon name="sparkles" size={15} /> Ưu đãi
            </a>
          </nav>
          <a className="main-navigation__help" href="#goc-maker">
            <Icon name="book-open" size={16} /> Góc kiến thức
          </a>
        </div>
      </div>
    </header>
  );
}
