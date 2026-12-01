import { Icon } from "@/components/ui/icon";
import { HeaderActions } from "@/components/storefront-interactions";
import { CategoryNavigation } from "@/components/category-navigation";
import Form from "next/form";
import Link from "next/link";
import { storefrontCategories } from "@/lib/catalog/source";
import { categoryTree } from "@/lib/catalog/queries";
import { PrimaryNavigation } from "@/components/primary-navigation";

export async function SiteHeader() {
  const categories = await storefrontCategories();
  return (
    <>
      <header className="site-header" id="top">
        <div className="utility-bar">
          <div className="container utility-bar__inner">
            <p>
              {/* <span className="utility-bar__dot" /> */}
              Linh kiện cho dự án của bạn
              <span className="utility-bar__extra">
                {" "}
                · Hỗ trợ kỹ thuật: 0868686868
              </span>
            </p>
            <div className="utility-bar__links">
              <a href="#footer">Trợ giúp</a>
              <Link href="/track-order">Theo dõi đơn hàng</Link>
              <a href="#footer">Đăng nhập</a>
            </div>
          </div>
        </div>

        <div className="container masthead">
          <Link className="brand" href="/">
            <span className="brand__mark">
              <Icon name="cpu" size={25} strokeWidth={1.7} />
            </span>
            <span className="brand__copy">
              <strong>
                Mạch<span>Ultra</span>
              </strong>
              <small>LINH KIỆN & ROBOTICS</small>
            </span>
          </Link>

          <Form className="search-form" action="/products" role="search">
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
            <CategoryNavigation categories={categoryTree(categories)} />
            <PrimaryNavigation />
            <Link className="main-navigation__help" href="/#goc-maker">
              <Icon name="book-open" size={16} /> Góc kiến thức
            </Link>
          </div>
        </div>
      </header>
      <div className="site-header-spacer" aria-hidden="true" />
    </>
  );
}
