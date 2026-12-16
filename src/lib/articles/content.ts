import "server-only";
import { marked } from "marked";
import sanitizeHtml, { type Tag } from "sanitize-html";
import {
  articleImageAlignments,
  articleImageBucket,
  articleImageFolder,
  articleImageWidths,
  isArticleLink,
} from "./model";

const color =
  /^(?:#[\da-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\))$/i;

function isArticleImageUrl(src: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return false;
  const prefix = new URL(
    `/storage/v1/object/public/${articleImageBucket}/${articleImageFolder}/`,
    base,
  ).href;
  return (
    src.startsWith(prefix) &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.webp$/i.test(
      src.slice(prefix.length),
    )
  );
}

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
      "img",
    ],
    allowedAttributes: {
      a: ["href"],
      span: ["style"],
      ol: ["start"],
      img: ["src", "alt", "style", "data-align", "loading", "decoding"],
    },
    allowedStyles: {
      span: { color: [color], "background-color": [color] },
      img: { width: [/^(?:25|50|75|100)%$/] },
    },
    allowProtocolRelative: false,
    nestingLimit: 32,
    exclusiveFilter: ({ tag, attribs }) => tag === "img" && !attribs.src,
    transformTags: {
      img: (tagName, { src, alt, style, "data-align": align }): Tag => {
        if (!src || !isArticleImageUrl(src)) return { tagName, attribs: {} };
        const width = style?.match(/^width:\s*(\d+%)\s*;?$/)?.[1];
        return {
          tagName,
          attribs: {
            src,
            alt: (alt ?? "").slice(0, 300),
            style: `width:${articleImageWidths.find((value) => value === width) ?? "100%"}`,
            "data-align":
              articleImageAlignments.find((value) => value === align) ??
              "center",
            loading: "lazy",
            decoding: "async",
          },
        };
      },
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

export function hasArticleContent(html: string) {
  if (html.includes("<img ")) return true;
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(?:nbsp|#160|#xA0);/gi, " ")
    .replace(/[\s\u200b-\u200d\ufeff]/gu, "");
  return !!text;
}
