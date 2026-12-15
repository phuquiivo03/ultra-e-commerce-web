import "server-only";
import TurndownService from "turndown";
import { hasArticleText, sanitizeArticleHtml } from "@/lib/articles/content";

const toMarkdown = new TurndownService({
  headingStyle: "atx",
  bulletListMarker: "-",
  codeBlockStyle: "fenced",
});
const escapeMarkdown = toMarkdown.escape.bind(toMarkdown);
toMarkdown.escape = (value) =>
  escapeMarkdown(
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
  ).replace(/~/g, "\\~");
toMarkdown.addRule("strikethrough", {
  filter: (node) => ["DEL", "S", "STRIKE"].includes(node.nodeName),
  replacement: (content) => `~~${content}~~`,
});
toMarkdown.addRule("inlineHtml", {
  filter: (node) =>
    node.nodeName === "U" ||
    (node.nodeName === "SPAN" && node.hasAttribute("style")),
  replacement: (_content, node) => node.outerHTML,
});

export function prepareArticleContent(source: string) {
  const html = sanitizeArticleHtml(source);
  return {
    html,
    markdown: toMarkdown.turndown(html),
    hasText: hasArticleText(html),
  };
}
