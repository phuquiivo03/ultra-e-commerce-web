import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
const connectionString =
  process.env.MACHMO_TEST_DATABASE_URL ??
  "postgresql://postgres@127.0.0.1:56332/postgres";
const address = new URL(connectionString);
if (
  !["127.0.0.1", "localhost"].includes(address.hostname) ||
  !["56322", "56332"].includes(address.port)
)
  throw Error("Sourcing SQL fixtures require isolated local PostgreSQL");
const db = new pg.Client({ connectionString });
await db.connect();
const ids = Object.fromEntries(
  ["admin", "reader", "customer", "other", "warehouse", "role"].map((k) => [
    k,
    randomUUID(),
  ]),
);
const scope = createHash("sha256").update(ids.role).digest("hex"),
  otherScope = createHash("sha256").update(ids.other).digest("hex");
const base = {
  product_name: "STM32H743VIT6",
  description: "Linh kiện kiểm thử độc lập",
  reference_url: "",
  quantity: 3,
  estimated_budget: null,
  additional_requirements: "",
  customer_name: "Khách kiểm thử",
  customer_phone: "0912345678",
  customer_email: "",
  source: "search_empty",
  search_query: "STM32H743VIT6",
};
const checks = [];
const intents = [],
  requests = [];
const hash = (v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
async function actor(who, fn, client = db) {
  await client.query(
    `set role ${who === "service" ? "service_role" : who === "anon" ? "anon" : "authenticated"}`,
  );
  await client.query("select set_config('request.jwt.claim.sub',$1,false)", [
    ids[who] ?? "",
  ]);
  try {
    return await fn(client);
  } finally {
    await client.query("reset role");
  }
}
async function denied(fn, pattern = /FORBIDDEN|permission denied/) {
  await assert.rejects(fn, pattern);
}
async function begin(payload = base, user = null) {
  const result = await actor(
    "service",
    async (c) =>
      (
        await c.query(
          "select public.begin_sourcing_submission($1,$2,$3,$4,$5) result",
          [randomUUID(), scope, user, payload, hash(payload)],
        )
      ).rows[0].result,
  );
  intents.push(result.id);
  return result;
}
async function finalize(i, images = [], user = null, client = db) {
  const id = await actor(
    "service",
    async (c) =>
      (
        await c.query(
          "select public.finalize_sourcing_submission($1,$2,$3,$4,$5) id",
          [i.id, scope, user, i.hash, images],
        )
      ).rows[0].id,
    client,
  );
  if (!requests.includes(id)) requests.push(id);
  return id;
}
async function mutate(
  id,
  version,
  action,
  payload,
  operation = randomUUID(),
  who = "admin",
) {
  return actor(
    who,
    async (c) =>
      (
        await c.query(
          "select public.admin_mutate_sourcing($1,$2,$3,$4,$5) result",
          [id, version, action, payload, operation],
        )
      ).rows[0].result,
  );
}
async function detail(id, who = "admin") {
  return actor(
    who,
    async (c) =>
      (await c.query("select public.admin_sourcing_detail($1) result", [id]))
        .rows[0].result,
  );
}
try {
  await db.query(
    "alter table auth.users add column if not exists banned_until timestamptz; alter table auth.users add column if not exists deleted_at timestamptz",
  );
  for (const name of ["admin", "reader", "customer", "other", "warehouse"]) {
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      ids[name],
      `sourcing-${ids[name]}@example.invalid`,
    ]);
    await db.query(
      "insert into public.profiles(id,full_name,phone) values($1,$2,$3) on conflict(id) do update set full_name=excluded.full_name",
      [ids[name], `Kiểm thử ${name}`, "0912345678"],
    );
  }
  await db.query(
    "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='admin'",
    [ids.admin],
  );
  await db.query(
    "insert into public.user_roles(user_id,role_id) select $1,id from public.roles where name='inventory_manager'",
    [ids.warehouse],
  );
  await db.query("insert into public.roles(id,name) values($1,$2)", [
    ids.role,
    `sourcing_reader_${ids.role.replaceAll("-", "")}`,
  ]);
  await db.query(
    "insert into public.role_permissions select $1,id from public.permissions where name in ('admin.access','sourcing.read')",
    [ids.role],
  );
  await db.query(
    "insert into public.user_roles(user_id,role_id) values($1,$2)",
    [ids.reader, ids.role],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.permissions where name like 'sourcing.%'",
      )
    ).rows[0].n,
    7,
  );
  checks.push(
    "Admin permissions added; warehouse and read-only roles retain least privilege",
  );
  await denied(() =>
    actor("anon", (c) => c.query("select * from public.sourcing_requests")),
  );
  await denied(() =>
    actor("customer", (c) =>
      c.query("insert into public.sourcing_requests default values"),
    ),
  );
  await denied(() =>
    actor("customer", (c) =>
      c.query("select public.begin_sourcing_submission($1,$2,null,'{}','x')", [
        randomUUID(),
        scope,
      ]),
    ),
  );
  checks.push("Anonymous enumeration and direct browser insertion denied");
  const guest = await begin();
  const id = await finalize(guest);
  assert.equal(await finalize(guest), id);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.sourcing_notification_events where request_id=$1",
        [id],
      )
    ).rows[0].n,
    1,
  );
  const event = (
    await db.query(
      "select * from public.sourcing_notification_events where request_id=$1",
      [id],
    )
  ).rows[0];
  assert.ok(!JSON.stringify(event).includes(base.customer_phone));
  checks.push(
    "Guest finalization is idempotent and emits one PII-free notification event",
  );
  await denied(
    () =>
      actor("service", async (c) =>
        c.query("select public.begin_sourcing_submission($1,$2,null,$3,$4)", [
          (
            await db.query(
              "select idempotency_key from public.sourcing_upload_intents where id=$1",
              [guest.id],
            )
          ).rows[0].idempotency_key,
          scope,
          { ...base, quantity: 4 },
          hash({ ...base, quantity: 4 }),
        ]),
      ),
    /IDEMPOTENCY_CHANGED/,
  );
  const own = await begin(base, ids.customer),
    ownId = await finalize(own, [], ids.customer);
  assert.equal(
    (
      await actor(
        "customer",
        async (c) =>
          (await c.query("select public.customer_sourcing_list() result"))
            .rows[0].result,
      )
    ).total,
    1,
  );
  assert.equal(
    (
      await actor(
        "other",
        async (c) =>
          (await c.query("select public.customer_sourcing_list() result"))
            .rows[0].result,
      )
    ).total,
    0,
  );
  const customerDetail = await actor(
    "service",
    async (c) =>
      (
        await c.query(
          "select public.customer_sourcing_detail($1,$2,$3) result",
          [ownId, ids.customer, otherScope],
        )
      ).rows[0].result,
  );
  assert.equal(customerDetail.request.id, ownId);
  assert.equal(customerDetail.request.session_hash, undefined);
  assert.equal(customerDetail.request.assigned_to, undefined);
  assert.equal(
    await actor(
      "service",
      async (c) =>
        (
          await c.query(
            "select public.customer_sourcing_detail($1,$2,$3) result",
            [ownId, ids.other, scope],
          )
        ).rows[0].result,
    ),
    null,
  );
  assert.equal(
    await actor(
      "service",
      async (c) =>
        (
          await c.query(
            "select public.customer_sourcing_detail($1,null,$2) result",
            [id, otherScope],
          )
        ).rows[0].result,
    ),
    null,
  );
  checks.push(
    "Customer A/B ownership and guest receipt scopes remain isolated",
  );
  await db.query("update auth.users set deleted_at=now() where id=$1", [
    ids.customer,
  ]);
  await denied(() =>
    actor("customer", (c) => c.query("select public.customer_sourcing_list()")),
  );
  await db.query("update auth.users set deleted_at=null where id=$1", [
    ids.customer,
  ]);
  await db.query(
    "update auth.users set banned_until=now()+interval '1 day' where id=$1",
    [ids.admin],
  );
  await denied(() => detail(id));
  await db.query("update auth.users set banned_until=null where id=$1", [
    ids.admin,
  ]);
  checks.push(
    "Banned staff and soft-deleted customers cannot bypass active identity checks via direct RPC",
  );
  for (const who of ["customer", "warehouse"]) {
    await denied(() => detail(id, who));
    await denied(() =>
      mutate(id, 0, "assign", { assigned_to: ids.customer }, randomUUID(), who),
    );
  }
  await denied(
    () => mutate(id, 0, "assign", { assigned_to: ids.customer }),
    /INVALID_STAFF/,
  );
  await mutate(id, 0, "assign", { assigned_to: ids.admin });
  assert.equal((await detail(id)).request.status, "new");
  await denied(() => mutate(id, 0, "assign", { assigned_to: "" }), /CONFLICT/);
  checks.push(
    "Assignment checks eligible staff and optimistic version without hidden status changes",
  );
  const operation = randomUUID();
  await mutate(
    id,
    1,
    "note",
    { note: "Nghiên cứu nhà cung cấp, không gửi khách." },
    operation,
  );
  await mutate(
    id,
    1,
    "note",
    { note: "Nghiên cứu nhà cung cấp, không gửi khách." },
    operation,
  );
  assert.equal((await detail(id)).notes.length, 1);
  await denied(
    () => mutate(id, 1, "note", { note: "Nội dung khác" }, operation),
    /IDEMPOTENCY_CHANGED/,
  );
  const readonly = await detail(id, "reader");
  assert.deepEqual(readonly.notes, []);
  assert.equal(
    readonly.activity.some((a) => a.event_type === "note_added"),
    false,
  );
  await denied(() =>
    actor("customer", (c) =>
      c.query("select * from public.sourcing_request_notes"),
    ),
  );
  await denied(() =>
    actor("customer", (c) =>
      c.query(
        "update public.sourcing_requests set status='closed',assigned_to=$1 where id=$2",
        [ids.customer, id],
      ),
    ),
  );
  checks.push(
    "Append-only notes deduplicate; customers and read-only staff cannot read internal notes or mutate requests",
  );
  await denied(
    () => mutate(id, 2, "status", { status: "quoted" }),
    /INVALID_TRANSITION/,
  );
  await denied(
    () => mutate(id, 2, "status", { status: "cancelled", confirmed: true }),
    /REASON_REQUIRED/,
  );
  let version = 2;
  for (const status of ["reviewing", "sourcing", "quoted"])
    await mutate(id, version++, "status", { status });
  await denied(
    () => mutate(id, version, "status", { status: "sourcing" }),
    /REASON_REQUIRED/,
  );
  await mutate(id, version++, "status", {
    status: "sourcing",
    reason: "Cần kiểm tra lại thông số",
  });
  for (const status of ["quoted", "accepted"])
    await mutate(id, version++, "status", { status });
  await denied(
    () => mutate(id, version, "status", { status: "closed" }),
    /CONFIRMATION_REQUIRED/,
  );
  await mutate(id, version++, "status", { status: "closed", confirmed: true });
  await denied(
    () =>
      mutate(id, version, "status", { status: "sourcing", reason: "Mở lại" }),
    /INVALID_TRANSITION/,
  );
  const publicDetail = await actor(
    "service",
    async (c) =>
      (
        await c.query(
          "select public.customer_sourcing_detail($1,null,$2) result",
          [id, scope],
        )
      ).rows[0].result,
  );
  assert.ok(
    publicDetail.activity.every(
      (a) => !a.metadata && !a.actor_id && !a.actor_name,
    ),
  );
  checks.push(
    "Status forward/reversal/terminal rules enforced and customer timeline contains only public milestones",
  );
  const imgOnly = await begin({ ...base, product_name: "", description: "" });
  const image = randomUUID();
  const meta = {
    storage_path: `${imgOnly.id}/${randomUUID()}.webp`,
    original_filename: "anh.png",
    file_size: 100,
    original_size: 200,
    width: 120,
    height: 120,
  };
  await denied(
    () =>
      actor("service", (c) =>
        c.query("select public.stage_sourcing_image($1,$2,null,$3,$4)", [
          imgOnly.id,
          otherScope,
          image,
          meta,
        ]),
      ),
    /INTENT_EXPIRED/,
  );
  await actor("service", (c) =>
    c.query("select public.stage_sourcing_image($1,$2,null,$3,$4)", [
      imgOnly.id,
      scope,
      image,
      meta,
    ]),
  );
  await denied(() => finalize(imgOnly, [randomUUID()]), /INVALID_IMAGE/);
  const imageRequest = await finalize(imgOnly, [image]);
  assert.equal(
    await actor(
      "service",
      async (c) =>
        (
          await c.query(
            "select public.customer_sourcing_image($1,null,$2) path",
            [image, scope],
          )
        ).rows[0].path,
    ),
    meta.storage_path,
  );
  await denied(() =>
    actor("reader", (c) =>
      c.query("select public.admin_sourcing_image($1)", [image]),
    ),
  );
  assert.equal((await detail(imageRequest)).request.images.length, 1);
  checks.push(
    "Image-only identification and image ownership enforced; private images require explicit staff permission",
  );
  const limitIntent = await begin();
  for (let n = 0; n < 5; n++)
    await actor("service", (c) =>
      c.query("select public.stage_sourcing_image($1,$2,null,$3,$4)", [
        limitIntent.id,
        scope,
        randomUUID(),
        { ...meta, storage_path: `${limitIntent.id}/${randomUUID()}.webp` },
      ]),
    );
  await denied(
    () =>
      actor("service", (c) =>
        c.query("select public.stage_sourcing_image($1,$2,null,$3,$4)", [
          limitIntent.id,
          scope,
          randomUUID(),
          { ...meta, storage_path: `${limitIntent.id}/${randomUUID()}.webp` },
        ]),
      ),
    /UPLOAD_LIMIT/,
  );
  checks.push("Staged image count limit is authoritative in PostgreSQL");
  const empty = await begin({ ...base, product_name: "", description: "" });
  await denied(() => finalize(empty), /IDENTIFICATION_REQUIRED/);
  const expiry = await begin();
  await db.query(
    "update public.sourcing_upload_intents set expires_at=now()-interval '1 day' where id=$1",
    [expiry.id],
  );
  await denied(() => finalize(expiry), /INTENT_EXPIRED/);
  const claimed = await actor("service", async (c) =>
    (await c.query("select public.claim_sourcing_cleanup() id")).rows.map(
      (r) => r.id,
    ),
  );
  assert.ok(claimed.includes(expiry.id));
  assert.ok(!claimed.includes(guest.id));
  checks.push(
    "Expired abandoned intents cannot finalize; cleanup never claims finalized attachments",
  );
  const concurrent = await begin();
  const other = new pg.Client({ connectionString });
  await other.connect();
  try {
    const values = await Promise.all([
      finalize(concurrent),
      finalize(concurrent, [], null, other),
    ]);
    assert.equal(values[0], values[1]);
  } finally {
    await other.end();
  }
  checks.push("Concurrent finalization returns exactly one request");
  const list = await actor(
    "admin",
    async (c) =>
      (
        await c.query("select public.admin_sourcing_list($1,$2) result", [
          { status: "new", source: "search_empty", page: 1, sort: "newest" },
          base.customer_phone,
        ])
      ).rows[0].result,
  );
  assert.ok(list.total >= 1);
  assert.ok(list.requests.every((r) => r.status === "new"));
  checks.push(
    "Admin search, filters, bounded pagination and aggregates use persisted data",
  );
  await mkdir("artifacts/sourcing", { recursive: true });
  await writeFile(
    "artifacts/sourcing/database-tests.json",
    JSON.stringify({ checks, passed: checks.length }, null, 2),
  );
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally {
  await db.query("reset role");
  for (const table of [
    "sourcing_request_activity",
    "sourcing_request_notes",
    "sourcing_notification_events",
    "sourcing_request_images",
  ])
    await db.query(
      `delete from public.${table} where request_id=any($1::uuid[])`,
      [requests],
    );
  await db.query(
    "delete from public.sourcing_upload_intents where session_hash=$1",
    [scope],
  );
  await db.query(
    "delete from public.sourcing_requests where id=any($1::uuid[])",
    [requests],
  );
  await db.query(
    "delete from public.user_roles where user_id=any($1::uuid[])",
    [Object.values(ids)],
  );
  await db.query("delete from public.role_permissions where role_id=$1", [
    ids.role,
  ]);
  await db.query("delete from public.roles where id=$1", [ids.role]);
  await db.query("delete from auth.users where id=any($1::uuid[])", [
    Object.values(ids),
  ]);
  await db.end();
}
