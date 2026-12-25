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
          {
            id: "hologram",
            label: "Đồ decor hologram",
            content: (
              <div className="hero-panel hero-panel--hologram "
              style={{
                color: "#fff"
              }}
              >
                <Image
                  className="hero-panel__background"
                  src={"https://sumcrmxjwtsukqdsiaoy.supabase.co/storage/v1/object/public/files/Background%20banner%20WebP.webp"} // ← link background
                  alt=""
                  fill
                  priority
                  sizes="100vw"
                  style={{ objectFit: "cover", objectPosition: "center", transform: "scaleX(-1)" }}
                />
                <div className="hero-panel__copy">
                  <Image
                    src={"https://sumcrmxjwtsukqdsiaoy.supabase.co/storage/v1/object/public/files/tai.webp"} // ← link background
                    alt=""
                    priority
                    width={400}
                    height={320}
                    style={{ width: 360, height: "auto" }}
                  />
                </div>
                <div className="hero-sourcing-art"
                style={{
                  marginLeft: "-100px",
                  marginTop: "-20px",
                }}
                >
                  <Image
                    style={{ width: 460, height: "auto" }}
                    src={"https://sumcrmxjwtsukqdsiaoy.supabase.co/storage/v1/object/public/files/prod.webp"} // ← link ảnh sản phẩm
                    width={1200}
                    height={890}
                    alt="Đồ decor hologram đế mecha RX-78-2"
                  />
                </div>
              </div>
            ),
          },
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
