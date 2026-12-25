import { notFound } from "next/navigation";
import { CollectionBanner } from "@/components/collection-banner";
import { Breadcrumb } from "@/components/breadcrumb";
import { storefrontCatalog } from "@/lib/catalog/source";
import { categoryAncestors } from "@/lib/catalog/queries";
import { CatalogClient } from "./catalog-client";
export async function CatalogPage({
  slug = "",
  params = new URLSearchParams(),
}: {
  slug?: string;
  params?: URLSearchParams;
}) {
  const data = await storefrontCatalog(slug, params);
  if (!data) notFound();
  const { category, categories, products, server } = data;
  return (
    <main id="main-content" className="catalog-page container">
      <Breadcrumb
        items={[
          { label: "Trang chủ", href: "/" },
          ...categoryAncestors(category, categories).map((c) => ({
            label: c.name,
            href: c.slug ? `/products/${c.slug}` : "/products",
          })),
          { label: category.name },
        ]}
      />
      {/* <CollectionBanner
        id="catalog-title"
        eyebrow={category.eyebrow}
        title="Khám phá"
        highlight={`${category.id === "all" ? "linh kiện" : category.name}.`}
        description={category.description}
      /> */}
      <CatalogClient
        key={category.id}
        category={category}
        products={products}
        server={server}
        initialSearch={params.toString()}
      />
      <CollectionBanner
        id="catalog-support-title"
        title="Chưa biết chọn"
        highlight="linh kiện nào?"
        description="Tìm linh kiện phù hợp cho dự án của bạn với sự hỗ trợ kỹ thuật."
        level={2}
        action={{ label: "Hỏi kỹ thuật", href: "#footer" }}
      />
    </main>
  );
}
