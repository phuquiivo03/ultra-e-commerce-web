import { ZaloSupportLink } from "@/components/zalo-support-link";
import Image from "next/image";
import { HeaderActions } from "@/components/storefront-interactions";
import { CategoryNavigation } from "@/components/category-navigation";
import "@/components/sourcing/search.css";
import { HeaderSearch } from "@/components/sourcing/search";
import { storefrontCategories } from "@/lib/catalog/source";
import { categoryTree } from "@/lib/catalog/queries";
import { PrimaryNavigation } from "@/components/primary-navigation";
import { fixtureMode } from "@/lib/supabase/env";
import { AccountMenu, HeaderAccount, HeaderAccountLinks } from "@/components/auth/account-menu";
import { Brand } from "@/components/brand";
import { shopZaloUrl } from "@/lib/server/support-contact";

export async function SiteHeader() {
  const categories = await storefrontCategories();
  const zalo = shopZaloUrl();
  return (
    <HeaderAccount fixture={fixtureMode()}>
      <header className="site-header" id="top">
        <div className="utility-bar">
          <div className="container utility-bar__inner">
            <div className=""></div>
            <div className="utility-bar__links">
              <a href="#footer">Trợ giúp</a>
              <HeaderAccountLinks />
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

          <HeaderActions account={<AccountMenu />} />
        </div>

        <div className="main-navigation">
          <div className="container main-navigation__inner">
            <CategoryNavigation categories={categoryTree(categories)} />
            <PrimaryNavigation />
          </div>
        </div>
      </header>
      <div className="site-header-spacer" aria-hidden="true" />
    </HeaderAccount>
  );
}
