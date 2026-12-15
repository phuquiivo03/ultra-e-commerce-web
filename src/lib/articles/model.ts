export const articleTypes = {
  project: "Dự án",
  review: "Đánh giá",
  news: "Tin tức",
} as const;

export type ArticleType = keyof typeof articleTypes;

export function isArticleLink(value: string) {
  if (!value || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return false;
  if (/^\/(?!\/)|^#./.test(value)) return true;
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !!url.hostname;
  } catch {
    return false;
  }
}
