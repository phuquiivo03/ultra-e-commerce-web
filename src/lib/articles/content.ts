import "server-only";
import { marked } from "marked";
import sanitizeHtml, { type Tag } from "sanitize-html";
import { isArticleLink } from "./model";

const color =
  /^(?:#[\da-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\))$/i;

export function sanitizeArticleHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      "p",
      "br",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "strong",
      "b",
      "em",
      "i",
      "s",
      "del",
      "strike",
      "u",
      "a",
      "span",
      "ul",
      "ol",
      "li",
      "blockquote",
      "pre",
      "code",
      "hr",
    ],
    allowedAttributes: { a: ["href"], span: ["style"], ol: ["start"] },
    allowedStyles: { span: { color: [color], "background-color": [color] } },
    allowProtocolRelative: false,
    nestingLimit: 32,
    transformTags: {
      a: (tagName, { href }): Tag =>
        href && isArticleLink(href)
          ? { tagName, attribs: { href } }
          : { tagName: "span", attribs: {} },
      ol: (tagName, { start }): Tag => ({
        tagName,
        attribs: /^\d{1,8}$/.test(start ?? "") ? { start } : {},
      }),
    },
  });
}

export function renderArticleHtml(
  html: string | null,
  markdown: string | null,
) {
  return sanitizeArticleHtml(
    html ?? marked.parse(markdown ?? "", { async: false }),
  );
}

export function hasArticleText(html: string) {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(?:nbsp|#160|#xA0);/gi, " ")
    .replace(/[\s\u200b-\u200d\ufeff]/gu, "");
  return !!text;
}
