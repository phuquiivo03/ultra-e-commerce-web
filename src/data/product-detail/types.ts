import type { CatalogProduct } from "@/data/catalog/types";
import type { PurchaseRules } from "@/data/storefront";

export type ProductImage = {
  src: string;
  alt: string;
  caption: string;
  diagram?: boolean;
};
export type Specification = { label: string; value: string; href?: string };
export type SpecificationGroup = { title: string; rows: Specification[] };
export type ProductDocument = {
  title: string;
  description: string;
  format: string;
  href?: string;
  download?: boolean;
  revision?: string;
  source: string;
};
export type ProductContent = PurchaseRules & {
  sku: string;
  mpn?: string;
  images: ProductImage[];
  keySpecifications: Specification[];
  specificationGroups: SpecificationGroup[];
  packageContents: string[];
  excludedItems?: string[];
  warnings?: string[];
  diagrams?: ProductImage[];
  documents?: ProductDocument[];
  compatibleSlugs?: string[];
};
export type DescriptionBlock =
  | { type: "paragraph" | "heading" | "callout"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | { type: "image"; image: ProductImage }
  | { type: "table"; caption: string; headers: string[]; rows: string[][] }
  | { type: "code"; language: string; code: string };
export type ProductReview = {
  id: string;
  author: string;
  rating: number;
  date: string;
  body: string;
  variant?: string;
  verified?: boolean;
  helpful?: number;
  images?: ProductImage[];
};
export interface ProductDetail
  extends Omit<CatalogProduct, keyof ProductContent>,
    ProductContent {
  demo: boolean;
  chipManufacturer?: string;
  boardManufacturer?: string;
  description: string[];
  descriptionHtml?: string;
  descriptionBlocks?: DescriptionBlock[];
  features?: string[];
  applications?: string[];
  variantDimensions?: { key: string; label: string; options: string[] }[];
  variantContent?: Record<string, Partial<ProductContent>>;
  explicitSelection?: boolean;
  relatedSlugs?: string[];
  tutorials?: {
    title: string;
    description: string;
    steps: string[];
    code?: string;
    language?: string;
  }[];
  questions?: { question: string; answer: string }[];
  reviews?: ProductReview[];
}
