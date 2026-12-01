import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
const db = new pg.Client({
  connectionString: "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
});
await db.connect();
try {
  await db.query(
    "analyze public.products;analyze public.product_variants;analyze public.categories;analyze public.spec_definitions;",
  );
  const sku = (
    await db.query(
      "select sku from public.product_variants where is_active order by id limit 1",
    )
  ).rows[0].sku;
  const queries = [
    {
      name: "exact-sku",
      sql: "select id,product_id,sku,price from public.product_variants where sku=$1 and is_active limit 1",
      params: [sku],
    },
    {
      name: "category-same-variant-filters",
      sql: `select p.id,p.name,min(v.price) match_price from public.products p join public.product_variants v on v.product_id=p.id where p.category_id in(select public.category_descendant_ids((select id from public.categories where slug='arduino'))) and v.is_active and v.price>=100000 and v.stock>0 and (p.specs||v.specs) @> '{"logic":"5V"}'::jsonb group by p.id,p.name order by match_price,p.id limit 12`,
      params: [],
    },
    {
      name: "trigram-search",
      sql: "select id,name from public.products where name operator(extensions.%) $1 order by extensions.similarity(name,$1) desc,id limit 12",
      params: ["Arduino"],
    },
  ];
  await db.query("begin");
  await db.query("set local role anon");
  const results = [];
  for (const q of queries) {
    const result = await db.query(
      `explain (analyze,buffers,format json) ${q.sql}`,
      q.params,
    );
    results.push({ name: q.name, plan: result.rows[0]["QUERY PLAN"][0] });
  }
  await db.query("rollback");
  await mkdir("artifacts/database", { recursive: true });
  await writeFile(
    "artifacts/database/query-plans.json",
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(
    JSON.stringify(
      results.map((r) => ({
        name: r.name,
        executionMs: r.plan["Execution Time"],
      })),
    ),
  );
} finally {
  await db.end();
}
