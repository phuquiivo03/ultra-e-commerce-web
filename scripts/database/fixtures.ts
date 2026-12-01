import { technicalColumns } from "../../src/data/catalog/mock-filter-config";
import { createHash } from "node:crypto";
import { productDetailFixtures } from "../../src/data/product-detail/fixtures";
import { mockCatalogProducts } from "../../src/data/catalog/mock-products";
import { products as homepageProducts } from "../../src/data/storefront";
import { catalogCategories } from "../../src/data/catalog/mock-categories";
import type { ProductDetail } from "../../src/data/product-detail/types";
export function stableId(value: string) {
  const hex = createHash("sha256")
    .update(`machmo-development-v2:${value}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export function fingerprint(value: unknown) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}
export type SeedRecord = {
  table: string;
  values: Record<string, unknown> & { id: string };
};
export function fixtureManifest() {
  const sourceProducts: ProductDetail[] = [...productDetailFixtures];
  const inventoryUnknown = new Set<string>();
  // Earlier UI adapters omitted a homepage model by image equality. Images are not identity.
  for (const p of homepageProducts) {
    if (sourceProducts.some((x) => x.slug === p.id || x.sku === p.sku))
      continue;
    inventoryUnknown.add(p.id);
    sourceProducts.push({
      ...p,
      slug: p.id,
      sku: p.sku ?? p.id,
      demo: true,
      categoryId:
        p.category === "Cảm biến"
          ? "sensors"
          : p.category === "Dụng cụ"
            ? "tools"
            : "arduino-accessories",
      origin: "unverified",
      comparisonGroup: "accessories",
      createdAt: "2026-12-01T00:00:00.000Z",
      popularity: 0,
      technicalSpecs: Object.fromEntries(
        (p.specifications ?? []).map((value, i) => [
          `Thông số ${i + 1}`,
          value,
        ]),
      ),
      images: p.image
        ? [
            {
              src: p.image,
              alt: p.name,
              caption: "Ảnh hiện có · chưa xác minh quyền sử dụng",
            },
          ]
        : [],
      keySpecifications: [],
      specificationGroups: [],
      packageContents: [],
      description: [p.name],
      // Availability is not a stock count: do not invent inventory for this omitted legacy record.
      stock: 0,
    });
  }
  const labelKeys: Record<string, string> = {
    "Vi điều khiển": "mcu",
    Flash: "flash",
    "Bộ nhớ Flash": "flash",
    PSRAM: "psram",
    Logic: "logic",
    "Điện áp logic": "logic",
    "Điện trở": "resistance",
    "Điện trở danh định": "resistance",
    "Công suất": "power",
    "Công suất danh định": "power",
    "Sai số": "tolerance",
    "Dung sai": "tolerance",
    "Kiểu chân": "lead_style",
  };
  function variantSpecs(
    p: ProductDetail,
    id: string,
    options?: Record<string, string>,
  ) {
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(options ?? {}))
      if (typeof p.technicalSpecs[key] === "string") result[key] = value;
    const content = p.variantContent?.[id];
    for (const row of [
      ...(content?.keySpecifications ?? []),
      ...(content?.specificationGroups ?? []).flatMap((g) => g.rows),
    ]) {
      const key = labelKeys[row.label];
      if (key) result[key] = row.value;
    }
    return result;
  }
  const records: SeedRecord[] = [];
  const conflicts: unknown[] = [];
  const missingStock: string[] = [];
  const unverifiedDocuments: unknown[] = [];
  const assets = new Set<string>();
  const definitionTypes = new Map<string, string>();
  const push = (
    table: string,
    values: Record<string, unknown> & { id: string },
  ) => records.push({ table, values });
  const sortedCategories = [...catalogCategories];
  const visited = new Set<string>();
  function category(id: string) {
    if (visited.has(id)) return;
    const c = sortedCategories.find((x) => x.id === id);
    if (!c) throw new Error(`Unknown fixture category: ${id}`);
    if (c.parentId) category(c.parentId);
    visited.add(id);
    push("categories", {
      id: stableId(`category:${id}`),
      parent_id: c.parentId ? stableId(`category:${c.parentId}`) : null,
      slug: c.slug || "all",
      name: c.name,
      description: c.description,
      is_active: true,
      sort_order: visited.size,
      ui_metadata: {
        icon: c.icon,
        eyebrow: c.eyebrow,
        family: c.family ?? null,
        sourceId: c.id,
        unverified: true,
      },
    });
  }
  for (const c of sortedCategories) category(c.id);
  const brandNames = [...new Set(sourceProducts.map((p) => p.brand))].sort();
  for (const name of brandNames)
    push("brands", {
      id: stableId(`brand:${name}`),
      name,
      slug: `fixture-${fingerprint(name).slice(0, 16)}`,
    });
  const bySlug = new Map(sourceProducts.map((p) => [p.slug, p]));
  const rawSources = [
    ...homepageProducts.map((p) => ({
      source: "homepage",
      slug: p.id,
      product: p,
    })),
    ...mockCatalogProducts.map((p) => ({
      source: "catalog",
      slug: p.slug,
      product: p,
    })),
  ];
  for (const { source, slug, product } of rawSources) {
    const chosen = bySlug.get(slug);
    if (product.stock === undefined) missingStock.push(`${source}:${slug}`);
    if (!chosen) {
      conflicts.push({
        source,
        slug,
        error: "Not represented in PDP canonical fixtures",
        original: product,
      });
      continue;
    }
    const differences = Object.keys(product).filter(
      (key) =>
        canonical(product[key as keyof typeof product]) !==
        canonical(chosen[key as keyof ProductDetail]),
    );
    if (differences.length)
      conflicts.push({
        source,
        slug,
        canonicalSource: "pdp",
        fields: differences,
        original: product,
      });
  }
  for (const p of sourceProducts) {
    for (const [key, value] of Object.entries(p.technicalSpecs)) {
      const type = Array.isArray(value)
        ? value.every((v) => typeof v === "number")
          ? "number_array"
          : "text_array"
        : typeof value === "string"
          ? "text"
          : typeof value;
      const previous = definitionTypes.get(key);
      if (previous && previous !== type)
        throw new Error(
          `Conflicting fixture definition ${key}: ${previous}/${type}`,
        );
      definitionTypes.set(key, type);
    }
  }
  for (const p of sourceProducts)
    for (const v of p.variants ?? [])
      for (const key of Object.keys(variantSpecs(p, v.id, v.options))) {
        const previous = definitionTypes.get(key);
        if (previous && previous !== "text")
          throw new Error(`Conflicting variant spec type: ${key}`);
        definitionTypes.set(key, "text");
      }
  for (const [key, type] of [...definitionTypes].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    push("spec_definitions", {
      id: stableId(`definition:${key}`),
      category_id: stableId("category:all"),
      key,
      label:
        Object.values(technicalColumns)
          .flat()
          .find((c) => c.key === key)?.label ??
        Object.entries(labelKeys).find(([, k]) => k === key)?.[0] ??
        key,
      data_type: type,
      unit: null,
      is_filterable: true,
      is_highlighted: false,
    });
  }
  for (const p of sourceProducts) {
    const id = stableId(`product:${p.slug}`);
    const {
      reviews: _reviews,
      popularity: _popularity,
      variants: _variants,
      ...raw
    } = p;
    void _reviews;
    void _popularity;
    void _variants;
    // Rich source content retained for auditing; technical data remains typed relational/JSONB data.
    const content = { ...raw, reviews: [], popularity: 0, unverified: true };
    push("products", {
      id,
      slug: p.slug,
      sku: p.sku,
      name: p.name,
      brand_id: stableId(`brand:${p.brand}`),
      category_id: stableId(`category:${p.categoryId}`),
      short_spec: p.specifications?.join(" · ") ?? null,
      description: p.description.join("\n\n"),
      specs: p.technicalSpecs,
      selling_unit: p.sellingUnit ?? "cái",
      package_contents: p.packageContents,
      technical_warnings: p.warnings ?? [],
      is_genuine: null,
      genuineness_evidence: null,
      data_verified: false,
      status: inventoryUnknown.has(p.slug) ? "draft" : "active",
      catalog_content: content,
    });
    const variants = p.variants?.length
      ? p.variants
      : [
          {
            id: "default",
            label: "Mặc định",
            price: p.price,
            stock: p.stock ?? 0,
          },
        ];
    for (const [index, v] of variants.entries()) {
      const variantId = stableId(`variant:${p.slug}:${v.id}`);
      const vc = p.variantContent?.[v.id];
      const sku =
        vc?.sku ??
        (variants.length === 1 ? p.sku : `${p.sku}-${v.id.toUpperCase()}`);
      push("product_variants", {
        id: variantId,
        product_id: id,
        name: v.label,
        sku,
        price: v.price,
        stock: v.stock,
        compare_at_price:
          variants.length === 1 ? (p.originalPrice ?? null) : null,
        attributes: v.options ?? { version: v.label },
        specs: variantSpecs(p, v.id, v.options),
        is_active: true,
        is_default: index === 0,
        min_order_qty:
          v.minimumQuantity ?? vc?.minimumQuantity ?? p.minimumQuantity ?? 1,
        quantity_step:
          v.quantityStep ?? vc?.quantityStep ?? p.quantityStep ?? 1,
        catalog_content: {
          sourceId: v.id,
          content: vc ?? {},
          unverified: true,
        },
      });
      for (const tier of v.pricingTiers ??
        vc?.pricingTiers ??
        p.pricingTiers ??
        [])
        push("price_tiers", {
          id: stableId(`tier:${variantId}:${tier.minimum}`),
          variant_id: variantId,
          min_qty: tier.minimum,
          price: tier.price,
        });
      for (const image of [
        ...(vc?.diagrams ?? []),
        ...(vc?.images ?? []).filter((i) => i.diagram),
      ]) {
        assets.add(image.src);
        const imageId = stableId(`diagram:${variantId}:${image.src}`);
        if (
          !records.some(
            (r) => r.table === "product_images" && r.values.id === imageId,
          )
        )
          push("product_images", {
            id: imageId,
            product_id: id,
            variant_id: variantId,
            url: image.src,
            alt_text: image.alt,
            sort_order: 20,
            image_type: "pinout",
          });
      }
      for (const document of vc?.documents ?? [])
        unverifiedDocuments.push({
          slug: p.slug,
          variant: v.id,
          ...document,
          reason:
            "No verified authorized source document; preserved in catalog_content only",
        });
      for (const slug of new Set(vc?.compatibleSlugs ?? []))
        if (bySlug.has(slug) && slug !== p.slug)
          push("product_relationships", {
            id: stableId(
              `relation:${p.slug}:${v.id}:${slug}:compatible_accessory`,
            ),
            product_id: id,
            variant_id: variantId,
            related_product_id: stableId(`product:${slug}`),
            relationship_type: "compatible_accessory",
          });
      for (const [i, image] of (vc?.images ?? []).entries()) {
        assets.add(image.src);
        if (!image.diagram)
          push("product_images", {
            id: stableId(`image:${variantId}:${i}`),
            product_id: id,
            variant_id: variantId,
            url: image.src,
            alt_text: image.alt,
            sort_order: i,
            image_type: "photo",
          });
      }
    }
    for (const image of [
      ...(p.diagrams ?? []),
      ...p.images.filter((i) => i.diagram),
    ]) {
      assets.add(image.src);
      const imageId = stableId(`diagram:${id}:${image.src}`);
      if (
        !records.some(
          (r) => r.table === "product_images" && r.values.id === imageId,
        )
      )
        push("product_images", {
          id: imageId,
          product_id: id,
          url: image.src,
          alt_text: image.alt,
          sort_order: 20,
          image_type: "pinout",
        });
    }
    for (const [i, image] of p.images.entries()) {
      assets.add(image.src);
      if (!image.diagram)
        push("product_images", {
          id: stableId(`image:${id}:${i}`),
          product_id: id,
          url: image.src,
          alt_text: image.alt,
          sort_order: i,
          image_type: "photo",
        });
    }
    for (const document of p.documents ?? [])
      unverifiedDocuments.push({
        slug: p.slug,
        ...document,
        reason:
          "No verified authorized PDF in source manifest; legacy URL preserved in source content",
      });
    for (const [type, slugs] of [
      ["related", p.relatedSlugs],
      ["compatible_accessory", p.compatibleSlugs],
    ] as const) {
      for (const slug of new Set(slugs ?? []))
        if (bySlug.has(slug) && slug !== p.slug)
          push("product_relationships", {
            id: stableId(`relation:${p.slug}:${slug}:${type}`),
            product_id: id,
            related_product_id: stableId(`product:${slug}`),
            relationship_type: type,
          });
    }
  }
  // Real providers are deferred. These methods are explicitly local-only test fixtures.
  for (const [code, name, fee, regions] of [
    [
      "standard",
      "Giao hàng tiêu chuẩn (thử nghiệm)",
      25000,
      ["hcm", "hanoi", "danang"],
    ],
    ["express", "Giao hàng nhanh (thử nghiệm)", 45000, ["hcm", "hanoi"]],
  ] as const)
    push("shipping_methods", {
      id: stableId(`shipping:${code}`),
      code,
      name,
      fee,
      is_active: true,
      is_test: true,
      regions: [...regions],
      estimate: code === "standard" ? "2–4 ngày làm việc" : "1–2 ngày làm việc",
    });
  const order = [
    "categories",
    "brands",
    "spec_definitions",
    "products",
    "product_variants",
    "price_tiers",
    "product_images",
    "product_documents",
    "product_relationships",
    "shipping_methods",
  ];
  records.sort((a, b) => order.indexOf(a.table) - order.indexOf(b.table));
  return {
    records,
    conflicts,
    missingStock,
    assets: [...assets].sort(),
    unverifiedDocuments,
    sourceCounts: {
      homepage: homepageProducts.length,
      catalog: mockCatalogProducts.length,
      pdp: productDetailFixtures.length,
    },
  };
}
