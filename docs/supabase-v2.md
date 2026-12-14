# VOLT Store Supabase V2

Local Next.js now uses a dedicated Supabase Cloud **dev** project (`pdmmvycduisakgnfdqhk`, `MACHMO_ENV=dev`). Hosted staging remains `sumcrmxjwtsukqdsiaoy`. See [database environments and CI/CD](database-environments.md) and [local setup](local-staging.md). Docker is not part of the application development setup.

## Run with the Cloud dev database

```sh
npm ci
# Configure .env.local using .env.example
npm run db:plan
npm run db:migrate
npm run dev
```

The dev project has the same 27 migrations as staging and its own catalog/media snapshot. Changes made locally affect dev. `MACHMO_LOCAL_DEVELOPMENT=true` enables loopback HTTP only in Next development outside Vercel; see the environment runbook for cookie/origin details.

Supabase CLI 2.121.0 is pinned in CI. Operator scripts select only `.env.local`, or `MACHMO_ENV_FILE=.env.staging` explicitly. `db:setup-local` is a compatibility alias that reads Cloud migration status; it does not generate credentials or start containers. `db:types` generates from the selected Cloud database. Offline UI fixtures still require explicit `NEXT_PUBLIC_CATALOG_SOURCE=fixtures` and legacy `MACHMO_ENV=local`; they are separate from Cloud dev.

## Database and migration history

The first migration contains the supplied original schema with a guard that refuses any existing public application tables. Apply it only to a fresh, empty database. The remaining migrations are additive V2, a separate atomic checkout migration, public catalog queries and explicit hardening discovered during tests. The supplied draft was not deployed as-is.

For an existing installation, first inspect actual schema, migration versions, table/column grants, policies, functions and data conflicts. Compare against the baseline, then reconcile migration history deliberately. Never blindly replay the baseline or mark a different schema as applied. Never reset a remote database. Both Cloud dev and staging have the versioned migration history; current deployment instructions are in the environment runbook.

The audit script emits metadata and record IDs, not customer contact information. It covers category cycles, duplicate defaults, invalid amounts/spec shapes, orphaned active products, legacy inventory and incomplete historical snapshots. A migration raises an explicit reconciliation error rather than deleting conflicting data or inventing replacement values. Order amount constraints are validated only after checking historical rows.

Existing active products without an active category ancestry are intentionally invisible. Unrelated hierarchy edits do not force hidden legacy records to be rewritten; making them visible requires valid inherited specifications. Existing order snapshot references are backfilled from currently referenced variants, as in the supplied draft; that is not evidence of an original historical SKU. Legacy inventory remains `legacy` and requires manual reconciliation before cancellation.

## Catalog rules

- Definitions inherit from category ancestors; the closest definition wins for a duplicate key. Variant specs override product specs. Scalars and arrays are checked against the effective definition. Numeric values use the definition's unit; unit-bearing legacy strings remain strings and are never guessed into numbers.
- Publishing requires a visible category, an active default variant, a recognized selling unit, valid specs and non-increasing quantity tiers no higher than the base price. Genuine claims require evidence. The admin publishing endpoint and its database RPC require live `admin.access` and `products.publish` permissions plus reviewed `data_verified=true`. Metadata cannot grant access. See [RBAC setup and bootstrap](rbac.md).
- Category, product, variant, tier, definition, review and order mutations acquire a private MVCC mutex before row locks. Checkout then locks products and variants in deterministic order. This deliberately serializes catalog writes for the initial small store and prevents stale-snapshot category cycles even at repeatable-read isolation. It is a throughput tradeoff, not an unmeasured production scalability claim. Trusted processes must acquire the mutex before manually locking catalog rows.
- Public restrictive RLS fences supplement permissive policies. Explicit table and column grants remove direct client writes to orders, stock, payments and moderation fields. The listing view uses invoker security. Trigger helpers and privileged RPCs are not client APIs.

The typed DAL uses explicit projections and batched relation queries. Homepage, category menus, PLP and PDP use database data. Pagination is bounded to 12 results, with a stable tie-breaker and whitelisted sorting. Search ranks exact product/variant SKU or MPN first, then trigram matches. Combined price/stock/spec filters must match the same active variant. Facet counts are category-wide discovery counts, rather than estimates computed from the current page. Mobile draft filters commit to the server when applied.

Product/variant images, verified documents and accessory relationships retain their product/variant foreign keys. Base and selected-variant images are combined without showing another variant's pinout. The original rich descriptive fixture content remains explicitly unverified; seeded reviews and popularity statistics are excluded.

Only public catalog queries use request-level React memoization. Authenticated clients are request-scoped; private endpoints return `private, no-store`. There is no Redis, separate backend, queue or external search service.

## Seed ownership and data quality

```sh
npm run db:seed                         # report only, default
npm run db:seed -- --apply              # configured Cloud dev only; optional
```

The report is in `artifacts/database/seed-{dry-run,apply}.json`. Sources include homepage, PLP, PDP, shopping configuration, images, variant content and relationships. PDP fixtures provide the documented canonical values for shared slugs; conflicting original values remain in the report. Stable slugs/SKUs determine identity; image equality does not. A homepage model omitted by an older image-based adapter is retained as a separate draft because no stock count was supplied.

IDs are deterministic. Parent categories precede children. The private seed registry allows updates only to seed-owned records and rejects conflicting IDs/natural keys or externally modified records. An unchanged seed does not restore purchased inventory. There is no destructive cleanup. Production seeding is prohibited. Staging requires an explicitly selected `.env.staging` profile and `--staging-authorized`. Seed uses the same project/TLS guards as migration. The current dev catalog was copied from staging; seeding is unnecessary.

All fixtures are unverified, `is_genuine` is null, and no reviews or historical sales are seeded. Existing sample category/product names are retained as source text; they must be reviewed before any real authenticity claim or publication. Test shipping methods are always `is_test=true` and are rejected by production checkout.

Source images are present locally, but the repository's prior README does not establish redistribution rights. The original fixture seed did not upload assets or promote documents as verified. The December 13 dev bootstrap copied eight existing staging catalog images to dev Storage. The seed report lists source documents and missing/unauthorized assets. `datasheet_url` is preserved; only manually verified documents should enter `product_documents`.

## Trusted asset uploads

`db:upload-assets` is a trusted local/authorized-staging CLI, not an anonymous upload endpoint. The default is a dry run. Provide a reviewed JSON manifest:

```json
[
  {
    "kind": "image",
    "path": "products/owned-photo.jpg",
    "productId": "a-valid-product-uuid",
    "authorized": true,
    "verified": true,
    "alt": "An accurate description"
  }
]
```

```sh
npm run db:upload-assets -- --manifest=/path/to/reviewed-manifest.json
npm run db:upload-assets -- --manifest=/path/to/reviewed-manifest.json --apply
```

Paths resolve inside `public/`, including symlink checks. Raster images are decoded, size/pixel checked, stripped of metadata and re-encoded as WebP. PDFs require a verified manifest, PDF header/EOF and passive-content checks; these checks are not a general PDF sanitizer. Object paths are content-addressed under the product/variant ID, replacements are disabled, and existing relationship conflicts fail closed. Product and variant ownership is checked before an upload. A failed relationship insertion may leave a public content-addressed object for manual review; no automatic destructive cleanup runs.

Catalog buckets intentionally contain public assets. Public URLs, including draft asset URLs, are not confidential. Never put customer data, supplier invoices, secrets or restricted documents in these buckets. Normal users cannot insert, update or delete catalog bucket objects even if another permissive policy exists.

## Checkout and order access

The browser stores variant IDs, quantities, selected flags and a checkout idempotency UUID. Recipient/invoice details and guest proofs are not persisted in browser storage. Buy Now remains independent of the cart; partial checkout removes only the accepted quantities.

`POST /api/checkout/context` creates a signed, expiring HttpOnly guest session and returns trusted shipping methods. Production uses a Secure `__Host-` cookie. Checkout/lookup/cancellation enforce same-origin JSON requests and database-backed distributed rate limits. Outside local development, configure `MACHMO_SITE_ORIGIN` and a trusted IP header that your reverse proxy overwrites. Missing or untrusted deployment configuration fails closed. Local origin matching accepts equivalent loopback hostnames on the same port only.

`create_order` is service-role-only. The route verifies identity with `getUser`; body-supplied user/admin IDs are ignored. Guest keys are scoped to the verified guest session, authenticated keys to the verified user. SQL normalizes duplicate variants, validates bounded quantities/minimums/steps, rechecks category/product/variant state and stock, calculates authoritative tier prices and shipping, checks integer expected totals and atomically writes complete snapshots plus inventory deductions. Equal retries return the same authorized order; changed payloads are rejected. Keep the same checkout session/idempotency key after an uncertain response.

## Google customer authentication

The application exposes Google as its only customer sign-in provider at `/login`. Supabase Auth's PKCE flow returns to `/auth/callback`, exchanges the code in a request-scoped SSR client, verifies the user with `getUser`, and checks the profile through own-row RLS. `/auth/complete-profile` creates a profile on first successful save; `/account/profile` edits it. The shared server/client validator accepts current ten-digit Vietnamese mobile numbers and normalizes `+84`/`84`/`0084` prefixes. Completion derives from valid name, phone and address; there is no completion flag or auth trigger.

The public application uses the existing `MACHMO_SITE_ORIGIN` setting as its explicitly trusted OAuth origin. For local development use `http://localhost:3000`; for the hosted staging site use `https://ultra-e-commerce-web.vercel.app`. In Google Cloud, create a Web OAuth client, add each application origin under Authorized JavaScript origins, and add the Supabase project's `/auth/v1/callback` under Authorized redirect URIs. Put the Google client ID and secret only in Supabase Auth → Providers → Google. In Supabase Auth → URL Configuration, set the Site URL to the canonical hosted origin and add `http://localhost:3000/auth/callback` and `https://ultra-e-commerce-web.vercel.app/auth/callback` to the redirect allow list. Use the exact deployed origin for a separately configured preview deployment.

No schema migration was needed: the existing `profiles(id, full_name, phone, address, created_at)` fields, authenticated column grants, RLS policies and restrictive `own_profile_fence` already provide the required ownership boundary. The profile form does not write email or provider tokens. The configured Auth settings report Google enabled, and an authorization request currently redirects to Google's account page. A full consent and callback roundtrip was not performed. Confirm the provider credentials, branded consent screen and deployed redirect allow list in the Supabase and Google Cloud dashboards before launch; this repository change does not edit either external dashboard.

The `/terms` and `/privacy` routes are concise application summaries so the sign-in screen has working links. They should be reviewed against the store's final legal and data-retention practices before launch.

Order codes are unpredictable. Guest order access requires the signed session or a high-entropy per-order proof; only hashes are stored in the database. The proof is shown for the user to copy and held only in React memory. A phone number is not an order credential. The old phone lookup RPC is removed. Lookup returns a limited summary with no recipient address, phone or email.

`cancel_order` restores only orders known to have deducted inventory, once. It rejects legacy inventory, paid/fulfilled orders and missing variants requiring manual reconciliation. COD is available; bank transfer stays pending until a real trusted payment process confirms it. There is no client route or RPC permission to mark an order paid. Coupons, invoices, online gateways, real shipping/address integrations and OTP recovery remain deferred. Customer sign-in uses the Google OAuth UI described above; existing server endpoints and SSR clients continue to use verified Supabase sessions. The Cloud dev Auth project has Google enabled.

## Checks and deployment

```sh
npm test
npm run test:db:pgtap
npm run test:rbac:sql
npm run test:rbac:http
npm run test:cloud:browser
npm run db:explain
npm run typecheck
npm run lint
MACHMO_DIST_DIR=.next-machmo-v2-build npm run build
```

Cloud checks use the selected dev profile. SQL suites should run sequentially because catalog writes share a mutex. Legacy loopback-only integration/compatibility scripts remain available for isolated regression work; they are not prerequisites for running this application and must not be redirected to Cloud by removing their guards. See [database-environments.md](database-environments.md) for the current test commands and main-to-staging migration workflow.

Executed results, source conflicts, audit metadata, query plans and UI captures live in `artifacts/database/`; the final implementation report identifies checks actually run and any limitations.

Before remote deployment: take and verify a managed backup plus a restore point; rehearse against an explicitly authorized staging clone; inspect actual migration history, grants/policies and all audit conflicts; verify real catalog data, asset rights, shipping methods and keys; run the same role/concurrency/HTTP tests against that staging environment. Coordinate an application maintenance/read-only window for permission changes. Review the coarse write mutex under measured load. Deploy additive migrations in order and regenerate types before deploying the app. Prefer a reviewed forward fix for application issues; restore from the verified backup only under a planned rollback procedure. Never infer legacy inventory deductions, seed production, or reset a remote database.
