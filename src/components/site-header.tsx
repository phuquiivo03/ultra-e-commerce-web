import { ZaloSupportLink } from "@/components/zalo-support-link";
import Image from "next/image";
import { HeaderActions } from "@/components/storefront-interactions";
import { CategoryNavigation } from "@/components/category-navigation";
import "@/components/sourcing/search.css";
import { HeaderSearch } from "@/components/sourcing/search";
import Link from "next/link";
import { storefrontCategories } from "@/lib/catalog/source";
import { categoryTree } from "@/lib/catalog/queries";
import { PrimaryNavigation } from "@/components/primary-navigation";
import { getCustomer, customerDisplay } from "@/lib/auth/server";
import { AccountMenu, LoginLink } from "@/components/auth/account-menu";
import { Brand } from "@/components/brand";
import { shopZaloUrl } from "@/lib/server/support-contact";

export async function SiteHeader() {
  const [categories, customer] = await Promise.all([storefrontCategories(), getCustomer()]);
  const zalo = shopZaloUrl();
  return (
    <>
      <header className="site-header" id="top">
        <div className="utility-bar">
          <div className="container utility-bar__inner">
            <div className=""></div>
            <div className="utility-bar__links">
              <a href="#footer">Trợ giúp</a>
              <Link href={customer ? "/account/orders" : "/track-order"}>{customer ? "Đơn hàng của tôi" : "Theo dõi đơn hàng"}</Link>
              {customer ? <Link href="/account/profile">Tài khoản của tôi</Link> : <LoginLink>Đăng nhập</LoginLink>}
            </div>
          </div>
        </div>

        <div className="container masthead">
          <Brand />

          <HeaderSearch />

          {zalo ? (
            <ZaloSupportLink className="masthead__contact" href={zalo}>
              <span className="masthead__contact-icon">
                <Image src="/zalo-icon.png" alt="" width={26} height={26} />
              </span>
              <span>
                <small>Cần tư vấn kỹ thuật?</small>
                <strong>Liên hệ qua Zalo</strong>
              </span>
            </ZaloSupportLink>
          ) : (
            <span className="masthead__contact" aria-hidden="true" />
          )}

          <HeaderActions account={<AccountMenu customer={customer ? customerDisplay(customer) : null} />} />
        </div>

        <div className="main-navigation">
          <div className="container main-navigation__inner">
            <CategoryNavigation categories={categoryTree(categories)} />
            <PrimaryNavigation />
          </div>
        </div>
      </header>
      <div className="site-header-spacer" aria-hidden="true" />
    </>
  );
}
