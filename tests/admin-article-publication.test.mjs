import assert from "node:assert/strict";
import test from "node:test";
import sanitizeHtml from "sanitize-html";
import { loadServer } from "./admin-orders/load-server.mjs";

const id = "6f45786d-18fd-479c-a02f-45a071a01dd2";
const version = "2026-12-15T05:10:00+00:00";
const nextVersion = "2026-12-15T05:11:00+00:00";
const model = loadServer("src/lib/articles/model.ts");
const blog = loadServer("src/lib/blog/model.ts", {
  "@/data/projects": loadServer("src/data/projects.ts"),
  "@/lib/articles/model": model,
});
const content = loadServer("src/lib/articles/content.ts", {
  "./model": model,
  "sanitize-html": { default: sanitizeHtml },
});

class AuthorizationError extends Error {
  constructor(status) {
    super("FORBIDDEN");
    this.status = status;
  }
}

const security = loadServer("src/lib/server/security.ts", {
  "next/headers": {},
  "@/lib/auth/authorization": { AuthorizationError },
  "@/lib/supabase/server": { deploymentEnvironment: () => "local" },
  "./runtime-policy": loadServer("src/lib/server/runtime-policy.ts"),
});

function articlePublication(rowOverrides = {}, options = {}) {
  const row = {
    id,
    title: "Đèn LED",
    slug: "den-led",
    updated_at: version,
    cover_url: null,
    content_html: "<p>Nội dung bài viết.</p>",
    content: "Nội dung bài viết.",
    is_published: false,
    published_at: null,
    ...rowOverrides,
  };
  const mutations = [];
  const tags = [];
  const paths = [];
  let dbCalls = 0;

  const { changeArticlePublication } = loadServer(
    "src/lib/admin/article-publication.ts",
    {
      "next/cache": {
        revalidateTag: (...args) => tags.push(args),
        revalidatePath: (path) => paths.push(path),
      },
      "@/lib/admin/article-access": {
        requireArticleAccess: async () => {
          if (options.denied) throw new AuthorizationError(options.denied);
        },
      },
      "@/lib/admin/articles": loadServer("src/lib/admin/articles.ts"),
      "@/lib/articles/content": content,
      "@/lib/blog/model": blog,
      "@/lib/server/security": security,
      "@/lib/supabase/server": {
        createPrivilegedSupabase: () => ({
          from(table) {
            assert.equal(table, options.collection ?? "articles");
            dbCalls++;
            const filters = {};
            let fields = [];
            let values;
            const query = {
              select(columns) {
                fields = columns.split(", ");
                return query;
              },
              eq(key, value) {
                filters[key] = value;
                return query;
              },
              update(update) {
                values = update;
                return query;
              },
              async maybeSingle() {
                if (values) {
                  mutations.push({ filters, values });
                  if (options.concurrentUpdate) return { data: null };
                }
                if (
                  Object.entries(filters).some(
                    ([key, value]) => row[key] !== value,
                  )
                )
                  return { data: null };
                if (values)
                  Object.assign(row, values, { updated_at: nextVersion });
                return {
                  data: Object.fromEntries(
                    fields.map((field) => [field, row[field]]),
                  ),
                };
              },
            };
            return query;
          },
        }),
      },
    },
  );
  return {
    row,
    mutations,
    tags,
    paths,
    get dbCalls() {
      return dbCalls;
    },
    update: (body = {}, origin = "http://localhost") =>
      changeArticlePublication(
        new Request("http://localhost/api/admin/articles/publication", {
          method: "PATCH",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            id,
            updated_at: version,
            is_published: true,
            ...body,
          }),
        }),
        options.collection,
      ),
  };
}

test("article status changes publish and withdraw the saved content and expire the blog cache", async () => {
  const h = articlePublication();
  const published = await h.update();
  assert.equal(published.status, 200);
  assert.match(published.headers.get("cache-control"), /no-store/);
  const { article } = await published.json();
  assert.equal(article.is_published, true);
  assert.equal(article.updated_at, nextVersion);
  assert.equal(article.content, undefined);
  assert.equal(h.row.content_html, "<p>Nội dung bài viết.</p>");
  assert.ok(Number.isFinite(Date.parse(h.row.published_at)));

  const withdrawn = await h.update({
    updated_at: nextVersion,
    is_published: false,
  });
  assert.equal(withdrawn.status, 200);
  assert.equal(h.row.is_published, false);
  assert.equal(h.row.published_at, null);
  assert.deepEqual(h.tags, [
    [blog.blogCacheTag, { expire: 0 }],
    [blog.blogCacheTag, { expire: 0 }],
  ]);
  assert.deepEqual(h.paths, [
    "/admin/articles",
    `/admin/articles/${id}/edit`,
    "/admin/articles",
    `/admin/articles/${id}/edit`,
  ]);
  assert.deepEqual(
    h.mutations.map(({ filters }) => filters),
    [
      { id, updated_at: version },
      { id, updated_at: nextVersion },
    ],
  );
});

test("publication rejects unauthorized, empty and stale updates while withdrawal still works on old rows", async () => {
  for (const denied of [401, 403]) {
    const h = articlePublication({}, { denied });
    assert.equal((await h.update()).status, denied);
    assert.equal(h.dbCalls, 0);
  }
  const foreign = articlePublication();
  assert.equal(
    (await foreign.update({}, "https://outside.invalid")).status,
    403,
  );
  assert.equal(foreign.dbCalls, 0);

  const empty = articlePublication({ content_html: "<p>&nbsp;</p>" });
  assert.equal((await empty.update()).status, 400);
  assert.equal(empty.mutations.length, 0);

  const stale = articlePublication({}, { concurrentUpdate: true });
  assert.equal((await stale.update()).status, 409);
  assert.equal(stale.tags.length, 0);
  assert.equal(stale.row.is_published, false);

  const legacy = articlePublication({
    title: "",
    content_html: null,
    content: null,
    is_published: true,
  });
  assert.equal((await legacy.update({ is_published: false })).status, 200);
  assert.equal(legacy.row.is_published, false);
});

test("project publication only expires the projects cache and admin pages", async () => {
  const h = articlePublication({}, { collection: "projects" });
  assert.equal((await h.update()).status, 200);
  assert.equal(h.row.is_published, true);
  assert.deepEqual(h.tags, [["public-projects", { expire: 0 }]]);
  assert.deepEqual(h.paths, ["/admin/projects", `/admin/projects/${id}/edit`]);
});
