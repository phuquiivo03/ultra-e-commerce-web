import type { CatalogVariant } from "@/data/catalog/types";
import type { Product } from "@/data/storefront";
import type {
  ProductContent,
  ProductDetail,
} from "@/data/product-detail/types";

export function selectedVariant(
  product: ProductDetail,
  selection: Record<string, string>,
) {
  return product.variants?.find((variant) =>
    product.variantDimensions?.every(
      (dimension) =>
        (variant.options?.[dimension.key] ?? variant.label) ===
        selection[dimension.key],
    ),
  );
}
export function variantContent(
  product: ProductDetail,
  variant?: CatalogVariant,
): ProductContent {
  return {
    ...product,
    ...(variant ? product.variantContent?.[variant.id] : {}),
  };
}
export function purchaseProduct(
  product: ProductDetail,
  variant?: CatalogVariant,
): Product {
  const content = variantContent(product, variant);
  return {
    ...product,
    ...content,
    id: product.databaseId ? (variant?.id ?? product.variantId ?? product.id) : variant ? `${product.id}-${variant.id}` : product.id,
    variantId: product.databaseId ? (variant?.id ?? product.variantId) : undefined,
    sku: variant?.sku ?? content.sku,
    name: variant ? `${product.name} — ${variant.label}` : product.name,
    variantLabel: variant?.label,
    requiresVariantSelection: false,
    price: variant?.price ?? product.price,
    priceMax: undefined,
    originalPrice: variant ? variant.originalPrice : product.originalPrice,
    originalPriceMax: undefined,
    stock: variant?.stock ?? product.stock,
    availability:
      (variant?.stock ?? product.stock) === 0
        ? "out-of-stock"
        : product.availability,
    minimumQuantity: variant?.minimumQuantity ?? content.minimumQuantity,
    quantityStep: variant?.quantityStep ?? content.quantityStep,
    pricingTiers: variant?.pricingTiers ?? content.pricingTiers,
    image: content.images.find((image) => !image.diagram)?.src ?? product.image,
  };
}
export function availableOption(
  product: ProductDetail,
  selection: Record<string, string>,
  key: string,
  value: string,
) {
  return (
    product.variants?.some(
      (variant) =>
        variant.stock > 0 &&
        product.variantDimensions?.every((dimension) => {
          const expected =
            dimension.key === key ? value : selection[dimension.key];
          return (
            !expected ||
            (variant.options?.[dimension.key] ?? variant.label) === expected
          );
        }),
    ) ?? false
  );
}
export function sectionLinks(
  product: ProductDetail,
  content: ProductContent,
  hasDescription = product.description.length > 0,
) {
  return [
    ...(hasDescription ||
      content.packageContents.length ||
      content.specificationGroups.some((group) => group.rows.length) ||
      content.warnings?.length
      ? [{ id: "gioi-thieu", label: "Tổng quan" }]
      : []),
    { id: "huong-dan-mua-hang", label: "Hướng dẫn mua hàng" },
    ...(content.diagrams?.length
      ? [{ id: "so-do", label: "Sơ đồ kết nối" }]
      : []),
    ...(content.documents?.length
      ? [{ id: "tai-lieu", label: "Tài liệu" }]
      : []),
    ...(product.tutorials?.length
      ? [{ id: "huong-dan", label: "Hướng dẫn" }]
      : []),
    // { id: "danh-gia", label: "Đánh giá" },
    ...(product.questions?.some((question) => question.answer)
      ? [{ id: "hoi-dap", label: "Hỏi đáp" }]
      : []),
  ];
}
