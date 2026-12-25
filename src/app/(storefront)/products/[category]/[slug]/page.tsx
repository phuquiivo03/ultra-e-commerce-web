import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/breadcrumb";
import { ProductCard } from "@/components/product-card";
import { ProductDetailExperience } from "@/components/product-detail/product-detail-experience";
import {
  ProductDescription,
  ProductQuestions,
  ProductServiceStrip,
  ProductSupportCard,
} from "@/components/product-detail/product-content";
import { ProductReviews } from "@/components/product-detail/product-reviews";
import { RecentlyViewedProducts } from "@/components/product-detail/recently-viewed-products";
import { storefrontDetail } from "@/lib/catalog/source";
import { categoryAncestors } from "@/lib/catalog/queries";
import { sanitizeArticleHtml } from "@/lib/articles/content";
import type { Product } from "@/data/storefront";
import type { ProductDetail } from "@/data/product-detail/types";

import "./product-detail.css";

export const revalidate = 900;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ category: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, category } = await params;
  const data = await storefrontDetail(slug);
  const product = data?.product;
  if (!product || product.categoryId !== category)
    return { title: "Không tìm thấy sản phẩm" };
  return {
    title: `${product.name} | VOLT Store`,
    description: product.description[0],
    robots: { index: Boolean(product.dataVerified), follow: true },
  };
}
function cardProduct(product: ProductDetail): Product {
  return {
    id: product.id,
    databaseId: product.databaseId,
    variantId: product.variantId,
    dataVerified: product.dataVerified,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price: product.price,
    originalPrice: product.originalPrice,
    originalPriceMax: product.originalPriceMax,
    discountPercent: product.discountPercent,
    priceMax: product.priceMax,
    image: product.image,
    sourceUrl: product.sourceUrl,
    availability: product.availability,
    specifications: product.specifications,
    sku: product.sku,
    stock: product.stock,
    art: product.art,
    detailHref: product.detailHref,
    requiresVariantSelection: Boolean(product.variants?.length),
    sellingUnit: product.sellingUnit,
    minimumQuantity: product.minimumQuantity,
    quantityStep: product.quantityStep,
    pricingTiers: product.pricingTiers,
  };
}
export default async function ProductDetailPage({ params }: Props) {
  const { slug, category: categoryId } = await params;
  const data = await storefrontDetail(slug);
  if (!data?.product || data.product.categoryId !== categoryId) notFound();
  const { descriptionHtml, ...product } = data.product;
  const html = descriptionHtml ? sanitizeArticleHtml(descriptionHtml) : "";
  const category = data?.category;
  const parents = category
    ? [...categoryAncestors(category, data!.categories), category].map((c) => ({
        label: c.name,
        href: c.slug ? `/products/${c.slug}` : "/products",
      }))
    : [{ label: "Tất cả linh kiện", href: "/products" }];
  const related = data!.related.filter((p) => p.id !== product.id);
  const references = related
    .filter((p) => !p.requiresVariantSelection)
    .map((p) => ({ ...p, id: p.variantId ?? p.id }));
  return (
    <main className="pdp-page container" id="main-content">
      <Breadcrumb
        items={[
          { label: "Trang chủ", href: "/" },
          ...parents,
          { label: product.name },
        ]}
      />
      {product.demo ? (
        <p className="pdp-demo-note">
          <span aria-hidden="true">◌</span> Bản mẫu giao diện · giá, tồn kho và
          cấu hình phát triển chưa xác minh · chỉ đặt đơn thử nghiệm
        </p>
      ) : null}
      <ProductDetailExperience
        key={product.id}
        product={product}
        references={references}
        description={html || product.description.length ? <ProductDescription product={product} html={html} /> : null}
        services={<ProductServiceStrip />}
        support={<ProductSupportCard />}
        afterTechnical={
          <>
            {/* <ProductReviews reviews={product.reviews} /> */}
            <ProductQuestions product={product} />
          </>
        }
      />
      {related.length ? (
        <section className="pdp-related" aria-labelledby="alternatives-title">
          <div className="pdp-heading-row">
            <h2 id="alternatives-title">Sản phẩm tương tự</h2>
            <span className="pdp-muted">
              So sánh thông số trước khi thay thế; không phải linh kiện thay thế
              trực tiếp.
            </span>
          </div>
          <div className="pdp-product-grid">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
      <RecentlyViewedProducts
        currentId={product.id}
        products={[...related, cardProduct(product)]}
      />
    </main>
  );
}
