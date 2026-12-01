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
import {
  detailCategory,
  getProductDetail,
  productDetailFixtures,
  resolveReferences,
} from "@/data/product-detail/fixtures";
import {
  getCategoryAncestors,
  catalogCategoryHref,
} from "@/data/catalog/mock-categories";
import type { Product } from "@/data/storefront";
import type { ProductDetail } from "@/data/product-detail/types";
import { purchaseProduct } from "@/lib/product-detail";
import "./product-detail.css";

type Props = { params: Promise<{ category: string; slug: string }> };
export function generateStaticParams() {
  return productDetailFixtures.map((product) => ({
    category: product.categoryId,
    slug: product.slug,
  }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, category } = await params;
  const product = getProductDetail(slug);
  if (!product || product.categoryId !== category)
    return { title: "Không tìm thấy sản phẩm" };
  return {
    title: `${product.name} | Mạch Mở`,
    description: product.description[0],
    robots: { index: false, follow: true },
  };
}
function cardProduct(product: ProductDetail): Product {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price: product.price,
    originalPrice: product.originalPrice,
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
  const product = getProductDetail(slug);
  if (!product || product.categoryId !== categoryId) notFound();
  const category = detailCategory(product);
  const parents = category
    ? [...getCategoryAncestors(category), category].map((item) => ({
        label: item.name,
        href: catalogCategoryHref(item),
      }))
    : [{ label: "Tất cả linh kiện", href: "/products" }];
  const related = resolveReferences(product.relatedSlugs).filter(
    (item) => item.id !== product.id,
  );
  const referenceSlugs = [
    ...new Set([
      ...(product.compatibleSlugs ?? []),
      ...Object.values(product.variantContent ?? {}).flatMap(
        (content) => content.compatibleSlugs ?? [],
      ),
    ]),
  ];
  const references = resolveReferences(referenceSlugs).map((item) =>
    purchaseProduct(
      item,
      item.variants?.find((variant) => variant.stock > 0),
    ),
  );
  return (
    <main className="pdp-page container" id="main-content">
      <Breadcrumb
        items={[
          { label: "Trang chủ", href: "/" },
          ...parents,
          { label: product.name },
        ]}
      />
      <p className="pdp-demo-note">
        <span aria-hidden="true">◌</span> Bản mẫu giao diện · giá, tồn kho và
        cấu hình minh họa · chưa nhận đơn hàng
      </p>
      <ProductDetailExperience
        key={product.id}
        product={product}
        references={references}
        description={<ProductDescription product={product} />}
        services={<ProductServiceStrip />}
        support={<ProductSupportCard />}
        afterTechnical={
          <>
            <ProductReviews reviews={product.reviews} />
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
              <ProductCard key={item.id} product={cardProduct(item)} />
            ))}
          </div>
        </section>
      ) : null}
      <RecentlyViewedProducts
        currentId={product.id}
        products={productDetailFixtures.map(cardProduct)}
      />
    </main>
  );
}
