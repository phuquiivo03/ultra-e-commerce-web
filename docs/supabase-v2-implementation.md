# VOLT Store V2 implementation report — December 1, 2026

> Historical implementation record. Current local development uses a dedicated Cloud dev project, with separate staging and CI migration deployment; see [database-environments.md](database-environments.md).

This report records the initial implementation and verification against an isolated local Supabase project. No remote project was accessed or migrated during that initial phase. A subsequent authorized Cloud staging migration is recorded in [the Cloud migration handoff](supabase-cloud-migration.md); the results below remain the historical local verification results. This is not a production-readiness certification.

## Delivered

- 10 versioned migrations: guarded original baseline, catalog V2, separate atomic create/cancel order flow, public catalog query API, and tested hardening. The supplied draft was reviewed and changed rather than deployed blindly.
- Pinned Supabase JS/SSR clients, request-scoped identity checks, publishable browser key, server-only privileged client, environment isolation, fresh admin authorization, invoker catalog reads and restrictive RLS/column grants.
- Database-backed homepage, category tree, PLP and PDP; bounded 12-item pagination, SQL facets including prices, exact SKU/MPN then trigram search, same-variant filters, typed specs, images and accessory relationships. Native UI components, route paths and color styles are retained.
- Server checkout, scoped idempotency, canonical request hashing, trusted totals/shipping/tier prices, inventory locking/deduction, product/SKU snapshots, authenticated or high-entropy guest order access, distributed rate limits and repeatable cancellation. No live simulation can mark an order paid.
- Reference-only browser cart and checkout persistence, independent Buy Now, partial-cart removal using accepted order lines, verified-user favorites and moderated review submission. The original mock flow remains an explicit local fixture mode.
- Local-only ownership-aware dry-run seed, audit/type-generation/query-plan scripts, a reviewed-manifest asset uploader, role/concurrency/legacy/HTTP/browser test suites and the deployment/backup procedure in [supabase-v2.md](supabase-v2.md).

## Actual migration status

Local PostgreSQL: **17.11**. Compatibility harness: **15.20**, using minimal Auth/Storage contracts rather than a full second Supabase stack.

- `20261201073407_baseline`
- `20261201073408_catalog_v2`
- `20261201073410_secure_checkout`
- `20261201074811_catalog_api`
- `20261201102828_publishing_hardening`
- `20261201103433_advisor_and_catalog_guards`
- `20261201104943_checkout_payload_validation`
- `20261201105430_visible_catalog_validation`
- `20261201111738_catalog_price_facets`
- `20261201113735_spec_array_matching`

The baseline refuses any existing public application table. Existing installations require their own schema/grant/policy audit and deliberate history reconciliation. Legacy upgrade tests verified conflict rollback, invisible orphaned active products, unchanged historical order fields and stock, and refusal to restore legacy inventory.

## Seed outcome

Sources: 8 homepage fixtures, 48 PLP fixtures and 56 PDP fixtures. The consolidated catalog retains 57 products and 63 variants. 56 products are visible; 1 omitted homepage model is held as a draft because no stock count was supplied. Its zero stock is a non-orderable placeholder, not an inferred inventory count.

| Entity | Seed records |
| --- | ---: |
| categories | 12 |
| brands | 13 |
| spec_definitions | 25 |
| products | 57 |
| product_variants | 63 |
| price_tiers | 11 |
| product_images | 46 |
| product_relationships | 14 |
| shipping_methods | 2 |

The second run reported **0 inserted, 0 updated, 243 unchanged**. There is no destructive seed cleanup or production seed path. All products remain unverified and no genuine flag was asserted. No reviews, orders or historical sales were seeded; test records were cleaned up, leaving **0 orders and 0 reviews**.

**2 source conflicts** remain reported, without hiding original source values:

- `esp32-wroom-32e`: id, name, sourceUrl, sku, specifications. Existing PDP values are the explicit canonical fixture source; the original values remain in the seed report.
- `hc-sr04`: id, name, brand, sourceUrl, sku, specifications. Existing PDP values are the explicit canonical fixture source; the original values remain in the seed report.

Missing local asset files: **0**. Uploaded assets: **0**. Documents not promoted as verified: **7**, retained in source metadata/report. Asset redistribution rights and document verification were not established by the supplied repository. Legacy datasheet URLs were not removed.

## Checks actually executed

| Check | Result |
| --- | --- |
| Existing pure TypeScript/unit suite | 32 passed |
| pgTAP security assertions | 16 passed |
| Supabase PostgreSQL 17 integration scenarios | 19 passed |
| PostgreSQL 15 compatibility scenarios | 18 passed |
| Fresh/legacy migration upgrade scenarios | 6 passed |
| Real authenticated HTTP sessions (A/B/admin) | 8 passed |
| Production browser scenarios | 14 passed |
| Storage SQL boundary checks | 4 passed |
| ESLint / TypeScript / production build | Passed |
| Local security advisors / schema lint | No warnings or errors / no schema errors |
| Browser runtime errors / serious accessibility violations scanned | None / none |

Database tests covered typed numeric arrays, invalid specs/tiers/defaults, category ancestry, unexpected permissive policies, A/B isolation, review moderation, duplicate normalization, price tampering, rollback, tier boundaries, scoped retries, cancellation, concurrent purchases and hierarchy edits at read-committed/repeatable-read isolation. HTTP tests verified real identity, spoofed identifiers, user-metadata admin denial and trusted-admin publishing gates. Browser checks exercised real COD checkout, Buy Now/cart preservation, guest proof access, changed-payload rejection, repeatable cancellation, mobile overflow/accessibility and private-value scans of browser chunks/storage.

Storage INSERT was denied despite a permissive policy, UPDATE affected no catalog objects, and native Storage protection rejected direct SQL DELETE. **The Storage HTTP upload path was not tested.** The SQL fixture and temporary permissive policies were rolled back.

## Query measurements and limits

EXPLAIN ANALYZE/BUFFERS plans are saved in `artifacts/database/query-plans.json`:

- exact-sku: 537.551 ms in this local run.
- category-same-variant-filters: 2216.488 ms in this local run.
- trigram-search: 502.328 ms in this local run.

These local Docker measurements are slow for this catalog size and are not a production latency/load claim. Profile and tune the measured queries/RLS paths under representative staging load before release. The deliberate catalog-write mutex is safe in tested scenarios but limits throughput. No Redis, queue, extra backend or search service was introduced.

## Remaining deployment work

- Review the two source conflicts, technical truth, inventory, category names/authenticity language, asset rights and the seven source document references. Replace unverified fixtures with reviewed records.
- Rehearse against an authorized staging clone after taking and verifying a backup/restore point. Audit that database's actual schema, grants, policies and history; resolve conflicts without deleting or guessing values. Do not replay the baseline or reset a remote database.
- Configure HTTPS project/origin settings and an overwritten trusted client-IP header. Use staging/production-specific keys; never reuse the local development credentials. A local CLI status line included development keys during setup; its saved log was sanitized. No production credential was used, and browser/git checks exclude the private values.
- Run real Storage upload/API tests with an authorized manifest, enable reviewed production shipping/address data and load-test the mutex/query paths. Public bucket URLs are never confidential.
- Real payment/shipping providers, automatic bank confirmation, coupons, invoices, OTP recovery and sign-in UI remain deferred. Bank transfer remains pending. Verified sessions are supported and tested, but there is no new login page.
- Preserve and manually reconcile legacy inventory before allowing cancellation. Snapshot references backfilled from current variants do not prove the historical SKU.

Deployment and backup/rollback steps are documented in [supabase-v2.md](supabase-v2.md). No production-readiness or remote-write success is claimed.

<details>
<summary>Changed and added workspace files</summary>

- `.env.example`
- `.gitignore`
- `AGENTS.md`
- `README.md`
- `artifacts/database/audit.json`
- `artifacts/database/auth-http.json`
- `artifacts/database/browser.json`
- `artifacts/database/integration-pg15.json`
- `artifacts/database/integration.json`
- `artifacts/database/legacy-upgrade.json`
- `artifacts/database/query-plans.json`
- `artifacts/database/seed-apply.json`
- `artifacts/database/seed-dry-run.json`
- `artifacts/database/storage-policy.json`
- `artifacts/database/ui/board-1440.png`
- `artifacts/database/ui/cart-390.png`
- `artifacts/database/ui/catalog-1440.png`
- `artifacts/database/ui/category-1440.png`
- `artifacts/database/ui/checkout-1440.png`
- `artifacts/database/ui/confirmation-1440.png`
- `artifacts/database/ui/esp32-s3-wroom-390.png`
- `artifacts/database/ui/home-1440.png`
- `artifacts/database/ui/products-390.png`
- `artifacts/database/ui/sensor-1440.png`
- `artifacts/database/ui/track-order-390.png`
- `artifacts/database/verification.json`
- `docs/supabase-v2-implementation.md`
- `docs/supabase-v2.md`
- `eslint.config.mjs`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `scripts/audit-database.mjs`
- `scripts/database/fixtures.ts`
- `scripts/explain-catalog.mjs`
- `scripts/generate-database-types.mjs`
- `scripts/seed-catalog.ts`
- `scripts/setup-local.mjs`
- `scripts/test-auth-http.mjs`
- `scripts/test-database.mjs`
- `scripts/test-legacy-migration.mjs`
- `scripts/test-postgres15.mjs`
- `scripts/test-storage-policy.mjs`
- `scripts/upload-catalog-assets.mjs`
- `scripts/validate-supabase.mjs`
- `src/app/api/admin/products/publish/route.ts`
- `src/app/api/cart/resolve/route.ts`
- `src/app/api/checkout/context/route.ts`
- `src/app/api/checkout/route.ts`
- `src/app/api/favorites/route.ts`
- `src/app/api/orders/cancel/route.ts`
- `src/app/api/orders/lookup/route.ts`
- `src/app/api/reviews/route.ts`
- `src/app/checkout/payment/[orderId]/page.tsx`
- `src/app/layout.tsx`
- `src/app/page.tsx`
- `src/app/products/[category]/[slug]/page.tsx`
- `src/app/products/[category]/page.tsx`
- `src/app/products/page.tsx`
- `src/components/catalog/catalog-client.tsx`
- `src/components/catalog/catalog-page.tsx`
- `src/components/catalog/mobile-filter-drawer.tsx`
- `src/components/catalog/product-pagination.tsx`
- `src/components/catalog/use-catalog-state.ts`
- `src/components/home/category-grid.tsx`
- `src/components/home/hero-section.tsx`
- `src/components/home/product-shelf.tsx`
- `src/components/product-card.tsx`
- `src/components/product-detail/product-detail-experience.tsx`
- `src/components/shopping/checkout-page.tsx`
- `src/components/shopping/fixture-order-pages.tsx`
- `src/components/shopping/order-pages.tsx`
- `src/components/shopping/shopping-chrome.tsx`
- `src/components/site-header.tsx`
- `src/components/storefront-interactions.tsx`
- `src/data/catalog/mock-filter-config.ts`
- `src/data/catalog/types.ts`
- `src/data/product-detail/types.ts`
- `src/data/storefront.ts`
- `src/lib/catalog.ts`
- `src/lib/catalog/dto.ts`
- `src/lib/catalog/queries.ts`
- `src/lib/catalog/source.ts`
- `src/lib/checkout-client.ts`
- `src/lib/product-detail.ts`
- `src/lib/server/order-route.ts`
- `src/lib/server/security.ts`
- `src/lib/shopping-catalog.ts`
- `src/lib/shopping.ts`
- `src/lib/supabase/client.ts`
- `src/lib/supabase/database.types.ts`
- `src/lib/supabase/env.ts`
- `src/lib/supabase/server.ts`
- `src/proxy.ts`
- `supabase/.gitignore`
- `supabase/config.toml`
- `supabase/migrations/20261201073407_baseline.sql`
- `supabase/migrations/20261201073408_catalog_v2.sql`
- `supabase/migrations/20261201073410_secure_checkout.sql`
- `supabase/migrations/20261201074811_catalog_api.sql`
- `supabase/migrations/20261201102828_publishing_hardening.sql`
- `supabase/migrations/20261201103433_advisor_and_catalog_guards.sql`
- `supabase/migrations/20261201104943_checkout_payload_validation.sql`
- `supabase/migrations/20261201105430_visible_catalog_validation.sql`
- `supabase/migrations/20261201111738_catalog_price_facets.sql`
- `supabase/migrations/20261201113735_spec_array_matching.sql`
- `supabase/tests/security.test.sql`
- `tests/load-typescript.mjs`
- `tests/shopping.test.mjs`
- `tsconfig.json`

</details>

## Cleanup

Stopped the isolated validation servers on ports 3117, 3118. The pre-existing development server on port 3000 was left untouched. Stopped and removed the disposable PostgreSQL 15 compatibility container. The local Supabase project and seeded data remain available on ports 56321/56322. Final changed-text and complete production browser-chunk scans found no private environment values.
