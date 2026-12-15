export const articleCoverTypes = ["image/jpeg", "image/png", "image/webp"];
export const articleCoverMaxBytes = 4 * 1024 * 1024;
export const articleContentMaxBytes = 240 * 1024;
export const articleSlugPattern = "[a-z0-9]+(?:-[a-z0-9]+)*";

export function articleSlug(title: string) {
  return title
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120)
    .replace(/-$/, "");
}

export const articleIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ArticleDraft = {
  id: string;
  title: string;
  slug: string;
  type: string;
  excerpt: string | null;
  content_html: string;
  cover_url: string | null;
  is_published: boolean;
  updated_at: string;
};
