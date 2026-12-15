import assert from "node:assert/strict";
import test from "node:test";
import { loadServer } from "./admin-orders/load-server.mjs";

const articleModel = loadServer("src/lib/articles/model.ts");
const model = loadServer("src/lib/blog/model.ts", {
  "@/lib/articles/model": articleModel,
});

test("blog filters and pagination use the same cache keys for URLs and server props", () => {
  const { blogListOptions, blogArticleOptions } = loadServer(
    "src/lib/blog/query-options.ts",
    { "./model": model },
  );
  const filters = model.parseBlogFilters(["project", "review"], ["2", "3"]);
  assert.equal(model.blogSearch(filters), "?type=project&page=2");
  assert.deepEqual(
    blogListOptions(filters).queryKey,
    blogListOptions(model.parseBlogFilters("project", "2")).queryKey,
  );
  assert.notDeepEqual(
    blogListOptions(filters).queryKey,
    blogListOptions({ ...filters, page: 1 }).queryKey,
  );
  assert.notDeepEqual(
    blogListOptions(filters).queryKey,
    blogListOptions({ ...filters, type: "review" }).queryKey,
  );
  assert.notDeepEqual(
    blogArticleOptions("mot-bai").queryKey,
    blogArticleOptions("bai-khac").queryKey,
  );
  assert.equal(
    model.blogSearch(model.parseBlogFilters("constructor", "999999999")),
    "",
  );
});

test("both blog queries require public articles and list rows omit article bodies", async () => {
  const calls = [];
  const entries = [
    {
      id: "public",
      slug: "visible",
      type: "project",
      title: "Visible",
      content: "# Heading",
      is_published: true,
    },
    {
      id: "draft",
      slug: "draft",
      type: "project",
      title: "Draft",
      content_html: "<h1>Draft</h1>",
      is_published: false,
    },
  ];
  const { getBlogList, getBlogArticle } = loadServer(
    "src/lib/blog/queries.ts",
    {
      "next/cache": { unstable_cache: (query) => query },
      react: { cache: (query) => query },
      "@/lib/articles/model": articleModel,
    "@/lib/articles/content": {
        renderArticleHtml: (html, markdown) => html ?? markdown,
      },
      "@/lib/supabase/env": {
        fixtureMode: () => false,
        publicSupabaseEnv: () => ({ url: "https://dev.example" }),
      },
      "@/lib/supabase/server": {
        createPublicSupabase: () => ({
          from(table) {
            const query = { table, filters: {} };
            calls.push(query);
            let matched = entries;
            const chain = {
              select(fields) {
                query.fields = fields;
                return chain;
              },
              eq(key, value) {
                query.filters[key] = value;
                matched = matched.filter((article) => article[key] === value);
                return chain;
              },
              order() {
                return chain;
              },
              async range() {
                return { data: matched };
              },
              async maybeSingle() {
                return { data: matched[0] ?? null };
              },
            };
            return chain;
          },
        }),
      },
      "./model": model,
    },
  );

  const list = await getBlogList({ page: 1, type: "project" });
  assert.deepEqual(
    list.articles.map(({ id }) => id),
    ["public"],
  );
  assert.equal(await getBlogArticle("draft"), null);
  assert.equal((await getBlogArticle("visible")).html, "# Heading");
  assert.ok(
    calls.every(
      ({ table, filters }) =>
        table === "articles" && filters.is_published === true,
    ),
  );
  assert.doesNotMatch(calls[0].fields, /\bcontent(?:_html)?\b/);
});
