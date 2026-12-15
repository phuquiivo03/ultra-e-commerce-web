import assert from "node:assert/strict";
import test from "node:test";
import sanitizeHtml from "sanitize-html";
import TurndownService from "turndown";
import { loadServer } from "./admin-orders/load-server.mjs";

const articleModel = loadServer("src/lib/admin/articles.ts");
const content = loadServer("src/lib/articles/content.ts", {
  "./model": loadServer("src/lib/articles/model.ts"),
  "sanitize-html": { default: sanitizeHtml },
});
const { renderArticleHtml } = content;
const { prepareArticleContent } = loadServer("src/lib/admin/article-content.ts", {
  "@/lib/articles/content": content,
  "sanitize-html": { default: sanitizeHtml },
  turndown: { default: TurndownService },
});

test("article HTML and Markdown both retain editor formatting", () => {
  const { html, markdown, hasText } = prepareArticleContent(
    '<h1>Bài viết</h1><h2>Phần</h2><h3>Mục</h3><h4>Bước</h4>' +
    '<p><strong>đậm</strong> <em>nghiêng</em> <s>gạch</s> ' +
    '<span style="color:#a12345;background-color:#ffff00">màu</span> ' +
    '<a href="/products">sản phẩm</a></p>' +
    '<ul><li>linh kiện</li></ul><ol start="3"><li>lắp ráp</li></ol>',
  );
  assert.ok(hasText);
  assert.match(markdown, /^# Bài viết\n\n## Phần\n\n### Mục\n\n#### Bước/);
  assert.match(markdown, /\*\*đậm\*\* _nghiêng_ ~~gạch~~/);
  assert.match(markdown, /\[sản phẩm\]\(\/products\)/);
  assert.match(markdown, /- +linh kiện\n\n3\. +lắp ráp/);
  for (const result of [renderArticleHtml(html, null), renderArticleHtml(null, markdown)]) {
    assert.match(result, /style="color:#a12345;background-color:#ffff00"/);
    assert.match(result, /<ol start="3">/);
  }
});

test("article content allows only safe formatting and preserves literal Markdown text", () => {
  const { html, markdown } = prepareArticleContent(
    '<p>Thẻ &lt;strong&gt; và ~~dấu~~</p>' +
    '<script>alert(1)</script><a href="java&#x09;script:alert(1)">Liên kết</a>' +
    '<span onclick="alert(1)" style="color:#112233;background-image:url(https://example.com)">màu</span>',
  );
  assert.equal(html, '<p>Thẻ &lt;strong&gt; và ~~dấu~~</p><span>Liên kết</span><span style="color:#112233">màu</span>');
  assert.match(renderArticleHtml(null, markdown), /Thẻ &lt;strong&gt; và ~~dấu~~/);
  assert.equal(prepareArticleContent("<p>&nbsp; <br></p>").hasText, false);
  assert.equal(articleModel.articleSlug("Đo Điện Áp – Bước 1"), "do-dien-ap-buoc-1");
});
