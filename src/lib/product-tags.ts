export const MAX_PRODUCT_TAGS = 3;
export const MAX_PRODUCT_TAG_LENGTH = 24;

export function normalizeProductTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  return tags
    .map((tag) => tag.normalize("NFC").trim().replace(/\s+/g, " "))
    .filter((tag) => {
      const key = tag.toLocaleLowerCase("vi");
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function parseProductTags(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((tag) => typeof tag === "string")) {
    throw new Error("Tag sản phẩm phải là danh sách các nhãn văn bản.");
  }
  const tags = normalizeProductTags(value);
  if (tags.length > MAX_PRODUCT_TAGS) {
    throw new Error(`Mỗi sản phẩm có tối đa ${MAX_PRODUCT_TAGS} tag.`);
  }
  if (tags.some((tag) => Array.from(tag).length > MAX_PRODUCT_TAG_LENGTH)) {
    throw new Error(`Mỗi tag có tối đa ${MAX_PRODUCT_TAG_LENGTH} ký tự.`);
  }
  return tags;
}
