# Supabase Cloud migration handoff — December 1, 2026

> Historical cutover report. As of December 13, 2026, local uses dedicated Cloud dev `pdmmvycduisakgnfdqhk`; staging remains `sumcrmxjwtsukqdsiaoy`. Current setup and main-branch CI/CD: [database-environments.md](database-environments.md). References below to shared staging, `.env` and local containers describe the earlier setup.

## Completed database migration

The local VOLT Store catalog was migrated to the explicitly configured Cloud staging project `sumcrmxjwtsukqdsiaoy`, running PostgreSQL 17.12. The target had no application tables, migration history, Auth users or Storage buckets before migration. All Cloud SQL connections used TLS with certificate and hostname verification.

The original 10 migrations were dry-run, applied and read back. A further migration, `20261201133051_cloud_service_grants.sql`, was added after Cloud verification exposed missing default service-role table grants. It was applied to both local and Cloud databases; that initial cutover ended with 11 migration versions. It grants the existing trusted publisher/uploader the specific reads, product-status update and image-link insert it needs. It does not add direct stock/order write privileges. Public RLS and the server-only checkout RPC boundary remain intact.

Data was copied from the actual local database in one transaction, rather than regenerated from fixtures. Counts and SHA-256 hashes matched for all 12 catalog tables and the private seed registry. The product timestamp trigger was temporarily disabled within that transaction so variant-derived statistics would not change the original `updated_at` values; it was enabled again before commit. All integrity triggers remained active. An initial comparison failure was rolled back before the corrected import.

| Entity | Cloud records |
| --- | ---: |
| Categories | 12 |
| Brands | 13 |
| Specification definitions | 25 |
| Products | 57: 56 visible, 1 draft |
| Variants | 63 |
| Price tiers | 11 |
| Image relationships | 46 |
| Product relationships | 14 |
| Shipping methods | 2, both test methods |
| Private seed ownership records | 243 |

There were no Auth users or orders to migrate and no source Storage objects. Existing image paths remain served from the application's `public/` directory. Storage buckets/policies were created by migrations. A generated one-pixel verification image was uploaded, downloaded, linked and removed during HTTP testing; source catalog assets were not uploaded and their redistribution rights were not asserted.

The full local archive is stored under the ignored `supabase/.temp/cloud-migration/` directory; its exact path and checksum are in `artifacts/database/cloud-preflight.json`. It was restored to a temporary database using the local Supabase administrative role, and 18 application/seed-registry tables matched the source. Temporary databases were removed. This archive rehearsal used `--no-owner --no-acl`; application grants were verified separately. No remote reset or migration-history repair was performed.

## Verification completed

- Initial Cloud cutover verification read back 11 migration versions and RLS on all 17 original application tables. The RBAC extension and latest staging checks are documented below.
- 20 pgTAP security assertions after the Cloud grant fix.
- Public REST visibility, draft hiding, 12-result pagination, SKU lookup and denied anonymous stock/checkout writes.
- Trusted publisher/uploader REST permissions.
- Transactional checkout, trusted total, scoped retry, changed-payload/price rejection, guest access isolation, repeat cancellation and exact stock restoration. Test orders were rolled back.
- Real Storage HTTP upload/read and image-link insertion; anonymous insert/update/delete boundaries; synthetic object/link cleanup.
- Database security advisors: no warning/error findings. Public/private schema lint: no errors.
- Cloud-generated public TypeScript types matched the existing checked-in types exactly.
- Production build using Cloud variables passed; all 27 browser JS/map chunks were scanned for the configured private values with no matches.
- An isolated local production server using Cloud passed eight browser/HTTP checks: home, PLP, PDP, runtime errors, cart resolution, foreign-origin rejection, Secure HttpOnly host-cookie issuance and checkout RPC rejection for an unavailable variant. Vercel's proxy header was simulated only on the loopback test server; this is not a claim that the public Vercel deployment was updated.

Single Cloud `EXPLAIN ANALYZE` samples were 1.066 ms for exact SKU, 6.010 ms for category/same-variant filters and 2.743 ms for trigram search. These are individual server execution measurements, not network latency percentiles or a production load test. The existing coarse catalog-write mutex still needs representative load testing before real commerce.

Evidence is in `artifacts/database/cloud-target-before.json`, `cloud-migrations.json`, `cloud-catalog-copy.json`, `cloud-verification.json`, `cloud-cli-checks.json`, `cloud-build.json`, `cloud-http-browser.json` and `cloud-query-plans.json`. Public-page screenshots are in `artifacts/database/ui/cloud-*.png`.

## RBAC foundation — December 2, 2026

The additive migration `20261202093616_rbac_foundation.sql` was applied to Cloud staging only, bringing that database's migration history to 12 versions. It adds the four RLS-protected RBAC tables and seeds three roles with 15 permissions. The existing storefront, customer accounts and orders were left untouched; there is no automatic administrator promotion. The migration rehearsal was rolled back before applying the same checksum-verified file on staging. Cloud-generated public database types were regenerated after application.

Staging results: 19 database security/integration checks passed in one transaction and were rolled back. Eight HTTP checks passed against Next.js and staging using temporary Auth users; all test users, role assignments and the temporary catalog product were removed. Checks covered anonymous and customer denial, forged metadata, direct REST role/permission write denial even for an admin, actual Storage HTTP upload denial, successful authorized product-manager publication, inventory-manager denial and immediate administrator revocation. Reports are in `artifacts/database/rbac-migration-plan.json`, `rbac-migration-apply.json`, `rbac-sql.json` and `rbac-http.json`. The SQL connection used verified TLS. Production and Vercel were not changed.

The admin product page then exposed missing `service_role` reads for `brands`, `categories`, `spec_definitions` and `price_tiers` on Cloud. Migration `20261202141039_admin_portal_service_role_grants.sql` was applied to staging, bringing its history to 14 versions. It adds those reads and column-scoped writes for the reference-data APIs; it grants no order writes. The original product-list REST query now returns 20 rows (57 total), and reference queries return 12 categories, 13 brands and 25 specification definitions. A privilege check confirmed order inserts remain denied. Production and Vercel were not changed.

## Manual Vercel handoff

The user chose to update Vercel manually. No Vercel variables, deployments, domains or project links were changed by the agent. The CLI was not authenticated.

An ignored, mode-0600 file, `.env.vercel.staging`, contains exactly the nine application runtime variables. It is ready for Vercel's environment-variable import. It excludes `SUPABASE_DATABASE_URL` and the database-owner password. Do not commit either actual environment file.

The configured application origin is `https://ultra-e-commerce-web.vercel.app` and the trusted header is `x-vercel-forwarded-for`, which Vercel overwrites. The application deliberately remains `MACHMO_ENV=staging`.

1. Deploy the reviewed code from this workspace to the existing Vercel project. The public domain returned **404** for `GET /api/cart/resolve`; the current source exposes this POST route and returns 405 to GET. Ensure the deployment contains the current API routes as well as the frontend.
2. In the project's Settings → Environment Variables, select Vercel's **Production** environment for the provided canonical domain and import `.env.vercel.staging`. Review/update existing entries with the same names. Vercel's deployment-environment label is separate from the application's `MACHMO_ENV=staging` value. Preview deployments need their own exact origin configuration.
3. Deploy a new build using those variables. Public variables are embedded at build time, so changing settings alone does not update an existing deployment. For this first cutover, use a fresh build without an existing build cache.
4. On the public domain, check the homepage, catalog/PDP, cart, checkout context, guest cookie, COD checkout/retry and cancellation. Check that `/api/cart/resolve` is present and that requests use the Cloud project.

The ignored `.env` on this workstation contains Cloud operator configuration, including the SQL connection. After this handoff, the user also requested that localhost share staging: `.env.local` now contains that development profile, documented in [local-staging.md](local-staging.md). Its loopback origin/development flag are separate from the hosted origin/proxy values in `.env.vercel.staging`. Do not copy the operator `.env` or the development profile into the Vercel runtime. The isolated Cloud build/test explicitly supplied the hosted Cloud variables at process startup.

Supabase Auth Site URL/redirect configuration and SMTP were not changed; configure them in the Dashboard before enabling hosted email sign-in/recovery flows. The current implementation has no sign-in UI and guest checkout does not require those email flows.

## Before real production sales

All imported catalog data remains unverified, genuine claims have not been asserted and shipping methods remain `is_test=true`. Review real product/inventory data, asset rights and actual shipping configuration before moving the application to `MACHMO_ENV=production`. Production checkout intentionally rejects the current unverified/test records. Real payment/shipping integrations and automatic bank confirmation remain outside this migration.

Local development data and containers were retained. An application rollback must use a version compatible with the Cloud schema; after real orders begin, do not point the live application back to the old local database. Prefer a forward fix and reconcile post-backup orders/inventory before any restore.
