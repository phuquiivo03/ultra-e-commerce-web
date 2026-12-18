import "server-only";
import sanitizeHtml from "sanitize-html";
import {
  getPublicCatalog,
  getCategories,
  getDetail,
} from "@/lib/catalog/queries";
import { catalogDto, specifications, type CatalogRow } from "@/lib/catalog/dto";
import { discountedPrice } from "@/lib/product-discount";
import { getBlogArticle, getBlogList } from "@/lib/blog/queries";
import {
  blogArticlePath,
  parseBlogFilters,
  isBlogSlug,
  articleCollections,
} from "@/lib/blog/model";
import type { CatalogCategory } from "@/data/catalog/types";
import type { ChatSource } from "./contract";

export function plainText(value: string, limit = 6000) {
  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
    nonTextTags: ["script", "style", "textarea", "option"],
  })
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .slice(0, limit);
}
const text = (value: string | null | undefined, limit = 160) =>
  plainText(value ?? "", limit);
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
const stringSchema = { type: "STRING" };
const collectionSchema = { type: "STRING", enum: ["articles", "projects"] };
export const toolDeclarations = [
  {
    name: "searchProducts",
    description:
      "Tìm tên, SKU, MPN (không dấu); giá VND và tồn kho cùng một biến thể. Tối đa 5 sản phẩm.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { ...stringSchema, maxLength: 160 },
        categorySlug: stringSchema,
        minPrice: { type: "INTEGER", minimum: 0 },
        maxPrice: { type: "INTEGER", minimum: 0 },
        inStock: { type: "BOOLEAN" },
      },
      required: ["query"],
    },
  },
  {
    name: "getProducts",
    description:
      "Đọc chi tiết tối đa 3 slug sản phẩm, biến thể và thông số public.",
    parameters: {
      type: "OBJECT",
      properties: {
        slugs: { type: "ARRAY", items: stringSchema, minItems: 1, maxItems: 3 },
      },
      required: ["slugs"],
    },
  },
  {
    name: "listContent",
    description:
      "Liệt kê tối đa 5 bài đã xuất bản. Không tìm toàn văn. type là phân loại có sẵn.",
    parameters: {
      type: "OBJECT",
      properties: {
        collection: collectionSchema,
        type: {
          ...stringSchema,
          description: `Phân loại hợp lệ: ${Object.entries(articleCollections)
            .map(
              ([collection, config]) =>
                `${collection}: ${Object.keys(config.labels).join(", ")}`,
            )
            .join("; ")}`,
        },
      },
      required: ["collection"],
    },
  },
  {
    name: "getContent",
    description: "Đọc bài viết/dự án đã xuất bản, tối đa 6000 ký tự.",
    parameters: {
      type: "OBJECT",
      properties: { collection: collectionSchema, slug: stringSchema },
      required: ["collection", "slug"],
    },
  },
];

export function validateTool(
  name: string,
  value: unknown,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Tham số tool phải là object.");
  const args = value as Record<string, unknown>;
  const allowed: Record<string, string[]> = {
    searchProducts: [
      "query",
      "categorySlug",
      "minPrice",
      "maxPrice",
      "inStock",
    ],
    getProducts: ["slugs"],
    listContent: ["collection", "type"],
    getContent: ["collection", "slug"],
  };
  if (
    !Object.hasOwn(allowed, name) ||
    Object.keys(args).some((key) => !allowed[name].includes(key))
  )
    throw new Error("Tool hoặc tham số không được hỗ trợ.");
  const validString = (v: unknown, max: number, empty = false) =>
    typeof v === "string" && v.length <= max && (empty || !!v.trim());
  const slug = (v: unknown) => validString(v, 140) && isBlogSlug(v as string);
  if (name === "searchProducts") {
    if (
      !validString(args.query, 160, true) ||
      (args.categorySlug !== undefined && !slug(args.categorySlug)) ||
      [args.minPrice, args.maxPrice].some(
        (v) =>
          v !== undefined && (!Number.isSafeInteger(v) || (v as number) < 0),
      ) ||
      (args.minPrice !== undefined &&
        args.maxPrice !== undefined &&
        (args.minPrice as number) > (args.maxPrice as number)) ||
      (args.inStock !== undefined && typeof args.inStock !== "boolean")
    )
      throw new Error("Bộ lọc không hợp lệ.");
  } else if (name === "getProducts") {
    if (
      !Array.isArray(args.slugs) ||
      args.slugs.length < 1 ||
      args.slugs.length > 3 ||
      !args.slugs.every(slug)
    )
      throw new Error("Danh sách slug không hợp lệ.");
  } else {
    if (args.collection !== "articles" && args.collection !== "projects")
      throw new Error("Collection không hợp lệ.");
    if (name === "getContent" && !slug(args.slug))
      throw new Error("Slug không hợp lệ.");
    if (
      name === "listContent" &&
      args.type !== undefined &&
      (!validString(args.type, 140) ||
        !parseBlogFilters(args.type, "1", args.collection).type)
    )
      throw new Error("Phân loại không hợp lệ.");
  }
  return args;
}

function safeImage(url: string) {
  return /^(https:\/\/|\/(?!\/))/.test(url) ? url : "";
}
function productSource(
  row: CatalogRow,
  variants = row.variants.filter((v) => v.is_active),
): ChatSource {
  const prices = variants.map((v) =>
    discountedPrice(v.price, row.discount_percent),
  );
  return {
    id: `product:${row.id}`,
    kind: "product",
    name: text(row.name),
    href: `/products/${encodeURIComponent(row.category?.slug ?? "all")}/${encodeURIComponent(row.slug)}`,
    image: safeImage(catalogDto(row).image ?? ""),
    price: Math.min(...prices),
    priceMax: Math.max(...prices),
    availability: variants.some((v) => v.stock > 0)
      ? "in-stock"
      : "out-of-stock",
  };
}
function specs(value: CatalogRow["specs"]) {
  const entries = Object.entries(specifications(value));
  return {
    values: Object.fromEntries(
      entries
        .slice(0, 20)
        .map(([key, value]) => [text(key, 80), text(String(value), 200)]),
    ),
    truncated: entries.length > 20,
  };
}
export function searchRows(
  rows: CatalogRow[],
  categories: CatalogCategory[],
  args: Record<string, unknown>,
) {
  const query = normalize(args.query as string);
  const categoryIds = new Set([args.categorySlug]);
  for (let i = 0; i < categories.length; i++) {
    for (const category of categories)
      if (category.parentId && categoryIds.has(category.parentId))
        categoryIds.add(category.slug);
  }
  return rows
    .flatMap((row) => {
      if (args.categorySlug && !categoryIds.has(row.category?.slug)) return [];
      const productCodes = [row.sku, row.mpn ?? ""].map(normalize);
      const nameMatch = normalize(row.name).includes(query);
      const variants = row.variants.filter((v) => {
        if (!v.is_active) return false;
        const price = discountedPrice(v.price, row.discount_percent);
        return (
          (args.minPrice === undefined || price >= (args.minPrice as number)) &&
          (args.maxPrice === undefined || price <= (args.maxPrice as number)) &&
          (args.inStock === undefined || v.stock > 0 === args.inStock) &&
          (!query ||
            nameMatch ||
            [...productCodes, normalize(v.sku), normalize(v.mpn ?? "")].some(
              (code) => code.includes(query),
            ))
        );
      });
      if (!variants.length) return [];
      const codes = [
        ...productCodes,
        ...variants.flatMap((v) => [normalize(v.sku), normalize(v.mpn ?? "")]),
      ];
      const rank = query && codes.includes(query) ? 0 : nameMatch ? 1 : 2;
      return [{ row, variants, rank }];
    })
    .sort(
      (a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name, "vi"),
    )
    .slice(0, 5);
}

export async function executeTool(
  name: string,
  input: unknown,
  sources: Map<string, ChatSource>,
) {
  const args = validateTool(name, input);
  const remember = (source: ChatSource) => {
    sources.set(source.id, source);
    return source;
  };
  const product = (row: CatalogRow, variants: CatalogRow["variants"]) => ({
    ...remember(productSource(row, variants)),
    slug: row.slug,
    sku: text(row.sku),
    mpn: text(row.mpn),
    specifications: specs(row.specs),
    variants: variants.slice(0, 10).map((v) => ({
      id: v.id,
      name: text(v.name),
      sku: text(v.sku),
      mpn: text(v.mpn),
      price: discountedPrice(v.price, row.discount_percent),
      availability: v.stock > 0 ? "in-stock" : "out-of-stock",
      minimumQuantity: v.min_order_qty,
      quantityStep: v.quantity_step,
      specifications: specs({
        ...specifications(row.specs),
        ...specifications(v.specs),
      }),
    })),
    truncated: variants.length > 10,
  });
  if (name === "searchProducts") {
    const [rows, categories] = await Promise.all([
      getPublicCatalog(),
      getCategories(),
    ]);
    return {
      products: searchRows(rows, categories, args).map(({ row, variants }) =>
        product(row, variants),
      ),
    };
  }
  if (name === "getProducts") {
    const rows = await getPublicCatalog();
    return {
      products: await Promise.all(
        (args.slugs as string[]).map(async (slug) => {
          const row = rows.find(
            (r) => r.slug === slug && r.variants.some((v) => v.is_active),
          );
          if (!row) return { slug, found: false };
          const detail = await getDetail(slug);
          return {
            ...product(
              row,
              row.variants.filter((v) => v.is_active),
            ),
            description: text(row.description, 1200),
            warnings: text(
              Array.isArray(row.technical_warnings)
                ? row.technical_warnings.join("; ")
                : String(row.technical_warnings),
              600,
            ),
            documents: detail?.product.documents?.slice(0, 5).map((d) => ({
              title: text(d.title),
              href:
                d.href && /^https:\/\//.test(d.href)
                  ? d.href.slice(0, 500)
                  : undefined,
            })),
            related: detail?.related
              .slice(0, 5)
              .map((p) => ({ slug: p.slug, name: text(p.name) })),
            detailsTruncated:
              (row.description?.length ?? 0) > 1200 ||
              (detail?.product.documents?.length ?? 0) > 5 ||
              (detail?.related.length ?? 0) > 5,
          };
        }),
      ),
    };
  }
  const collection = args.collection as "articles" | "projects";
  const contentSource = (article: {
    id: string;
    slug: string;
    title: string;
  }) =>
    remember({
      id: `${collection}:${article.id}`,
      kind: collection,
      name: text(article.title),
      href: blogArticlePath(article.slug, collection),
    });
  if (name === "listContent") {
    const result = await getBlogList(
      { page: 1, type: (args.type as string | undefined) ?? null },
      collection,
    );
    return {
      articles: result.articles.slice(0, 5).map((a) => ({
        ...contentSource(a),
        slug: a.slug,
        type: a.type,
        excerpt: text(a.excerpt, 300),
      })),
      truncated: result.hasNext || result.articles.length > 5,
    };
  }
  const article = await getBlogArticle(args.slug as string, collection);
  return article
    ? {
        ...contentSource(article),
        content: plainText(article.html),
        truncated: plainText(article.html, 6001).length > 6000,
      }
    : { found: false };
}
