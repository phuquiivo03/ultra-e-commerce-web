import Link from "next/link";
import { HomepageHeroCarousel } from "./hero-carousel";
import { SourcingArtwork } from "@/components/sourcing/artwork";
import "./hero-carousel.css";
import { ProductIllustration } from "@/components/product-illustration";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import type { CategoryNode } from "@/data/category-tree";

import { CategoryNavigation } from "@/components/category-navigation";
import Image from "next/image";

export function HeroSection({
  featuredProduct,
  categories,
}: {
  featuredProduct?: Product;
  categories: CategoryNode[];
}) {
  return (
    <section aria-label="Khám phá Mạch Ultra" className="hero-layout container">
      <CategoryNavigation categories={categories} variant="sidebar" />

      <HomepageHeroCarousel
        slides={[
          // {
          //   id: "catalog",
          //   label: "Linh kiện cho mọi dự án",
          //   content: (
          //     <div className="hero-panel">
          //       <div className="hero-panel__copy">
          //         <p className="hero-kicker">LINH KIỆN NHỎ. KHẢ NĂNG LỚN.</p>
          //         <h1>
          //           Muốn build cái lol gì,
          //           <br />
          //           thì bơi vào <em>đây.</em>
          //         </h1>
          //         <p className="hero-panel__description">
          //           Linh kiện điện tử, thiết bị và công cụ Super Vip Pro F**king
          //           Max, Ultra, Exclusive, Premium SSS Limited Edition cho mọi
          //           dự án sáng tạo của bro.
          //         </p>
          //         <div className="hero-panel__actions">
          //           <a className="button button--light" href="#san-pham-moi">
          //             Mua linh kiện <Icon name="arrow-right" size={17} />
          //           </a>
          //         </div>
          //       </div>

          //       <div className="hero-visual" aria-hidden="true">
          //         <div className="hero-visual__board">
          //           <ProductIllustration
          //             art={featuredProduct?.art ?? "controller"}
          //             image={featuredProduct?.image ?? ""}
          //             compact
          //             priority
          //           />
          //         </div>
          //         <div className="hero-visual__caption">
          //           <strong>{featuredProduct?.specifications?.[0]}</strong>
          //           <span>
          //             {featuredProduct?.specifications?.slice(1).join(" · ")}
          //           </span>
          //         </div>
          //       </div>
          //     </div>
          //   ),
          // },
          {
            id: "sourcing",
            label: "Tìm linh kiện theo yêu cầu",
            content: (
              <div className="hero-panel hero-panel--sourcing">
                <div className="hero-panel__copy">
                  <p className="hero-kicker">DỊCH VỤ TÌM NGUỒN LINH KIỆN</p>
                  <h2>
                    Bạn cần,
                    <br />
                    chúng tôi tìm.
                  </h2>
                  <p className="hero-panel__description">
                    Không tìm thấy linh kiện trên website? Gửi yêu cầu, VOLT Store
                    sẽ hỗ trợ tìm nguồn hàng và tư vấn sản phẩm phù hợp với dự
                    án của bạn.
                  </p>
                  <div className="hero-panel__actions">
                    <Link
                      className="button button--light"
                      href="/sourcing?source=homepage_hero"
                    >
                      Gửi yêu cầu tìm linh kiện{" "}
                      <Icon name="arrow-right" size={17} />
                    </Link>
                  </div>
                  <p className="hero-sourcing-trust">
                    Miễn phí yêu cầu · Tư vấn qua Zalo
                  </p>
                </div>
                <div className="hero-sourcing-art">
                  <Image style={{
                    width: 320,
                    height: "auto"
                  }} src={'/board.webp'} width={650} height={449} alt="board" />
                </div>
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
