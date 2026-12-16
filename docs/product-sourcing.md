# Product sourcing P0 — implementation and operations

> Môi trường hiện tại (13/12/2026): local dùng Supabase Cloud dev riêng; staging vẫn là project deploy. Chọn profile, migration và CI/CD theo [database-environments.md](database-environments.md). Các harness loopback bên dưới chỉ dành cho regression cô lập.


Implemented December 6, 2026. The working tree contains the complete feature. Both versioned migrations were rehearsed with rollback and then applied to the configured **staging** Supabase project. The application was built locally; it has not been deployed to an external application host.

## 1. Existing foundations reused

- Next.js App Router server pages, async route parameters, request-scoped Supabase SSR clients and the existing proxy.
- Existing storefront container, fonts, semantic color tokens, button conventions, `Icon`, `Breadcrumb`, `ProductIllustration`, `CategoryNavigation`, native `CategoryDrawer` and existing first hero content/artwork/CTA.
- `next/form` still submits header searches to `/products`; autocomplete uses the existing `catalog_search` RPC and catalog DTO loader. There was no prior autocomplete component or minimum query length; the new dropdown uses two characters.
- Existing profile/display helpers, `normalizeVietnamesePhone`, `CustomerAvatar`, account order navigation/CSS conventions, and `CopyButton`.
- Existing `AdminShell`, RBAC roles/permissions, compact Admin table/detail conventions, and database-backed `consume_rate_limit` infrastructure.
- Existing same-origin validation, bounded JSON reader, safe public errors, private cache headers, verified identity, HMAC guest cookie and project/environment guards.
- Existing Sharp dependency, official `ZALO_SUPPORT_URL`, Node test runner, Playwright, Axe and isolated PostgreSQL harness. No dependency was added.

All new customer and Admin interface copy is Vietnamese. Existing storefront brand/font/color tokens were not changed. The original first-slide wording was intentionally preserved exactly as requested.

## 2. Customer flows and entry points

Exactly three promotional locations lead to `/sourcing`:

1. Successfully completed empty autocomplete results: `/sourcing?source=search_empty&q=...`.
2. Existing desktop navigation and mobile drawer: `/sourcing?source=navigation`.
3. Homepage carousel slide 2: `/sourcing?source=homepage_hero`.

The search query is bounded to 160 characters, treated as text, and remains editable. Loading, errors, short/empty queries and matching results do not display the sourcing CTA. Abort handling and query matching prevent stale responses from displaying the wrong state.

The two-slide carousel has typed slide configuration, first-slide SSR, prioritized first artwork when an image exists, local token-colored technical SVG artwork, 7.5-second rotation, previous/next/dots, keyboard navigation, pause/play, touch swipes, inactive-slide `inert`, and hover/focus/document-visibility/reduced-motion pauses. Timers/listeners are disposed. It does not turn the homepage into a client page.

The service page has a compact introduction, three-section form, image drop zone and previews, four-step process sidebar, official Zalo action and compact FAQ. Name and Zalo phone are required; email is optional. Quantity is a positive integer; budget is an optional total VND estimate. Any of product name, description, valid reference URL or successfully attached image can identify the request. No shipping address or purchase/payment step is introduced.

Signed-in customers receive editable profile contact defaults without modifying their profile. Guests can submit without signing up. Validation focuses the first invalid input. Recoverable errors preserve entered values and successful uploads; failed images can be retried individually.

After finalization, `/sourcing/success/[id]` verifies the account/receipt before displaying a reference card, public status, copyable code and next steps. `/sourcing/requests/[id]` provides account/guest tracking. `/account/sourcing` and `/account/sourcing/[id]` provide private account history/detail, with 20-row pagination and public-only milestones.

A request code or UUID alone does not authorize access. Guest tracking uses the original signed, HttpOnly browser cookie; it is not a portable email/phone recovery system. The existing cookie lasts 30 days. Account requests require the original authenticated account, even if another person shares the browser cookie.

The browser stores only a submission key in session storage. A read-only resume operation recovers the finalized receipt after a lost response or restores the server-side valid draft and ready image metadata after an interrupted upload/refresh. Resume never creates or replaces the guest cookie, avoiding concurrent mount-effect cookie races. Unsubmitted keystrokes before the first validated begin operation are not autosaved.

## 3. Admin flows

`/admin/sourcing` provides actual aggregate cards, all status tabs, POST-body search (request code, product, description, customer name/phone), assignee/source/date/sort filters, stable 20-row server pagination, loading, empty and error states, compact desktop rows and mobile cards. Customer search terms/phone numbers are not added to URLs.

`/admin/sourcing/[id]` provides:

- Technical information, purchasing needs, private multi-image gallery, full-resolution link and previous/next preview controls.
- Customer contact/copy actions, a Zalo message template, and an explicit copy-number fallback for contacting the customer. No undocumented Zalo phone deep link or automatic message is used.
- Eligible staff assignment, reassignment, unassignment and self-claim. Assignment does **not** implicitly change status.
- Contextual status actions, explicit terminal confirmation, required reasons, optional internal notes and a separate explicit consultation record.
- Append-only internal notes and activity history, paged 30 rows at a time. Note visibility and management are separate capabilities.
- Version-conflict feedback and an explicit refresh action that preserves a drafted note.

All changes are authorized in the route and again in PostgreSQL. Mutation UUIDs deduplicate committed actions after a lost response. No inventory, order, quotation document, supplier purchase, checkout, QR or email/Zalo message is created.

## 4. Schema and migrations

Migrations:

- `20261206140726_product_sourcing_p0.sql`
- `20261206154821_sourcing_actor_hardening.sql`

New tables:

| Table | Purpose |
| --- | --- |
| `sourcing_upload_intents` | Session/account-bound draft, idempotency key, payload hash, 24-hour expiry, finalized request pointer and cleanup claim |
| `sourcing_requests` | Customer/product/contact/attribution, independent status, staff assignment, timestamps and version |
| `sourcing_request_images` | Scoped private object metadata, original/processed sizes, dimensions, ordering and request relationship |
| `sourcing_request_notes` | Internal append-only staff notes |
| `sourcing_request_activity` | Submission, assignment, status, note and consultation history, plus mutation deduplication |
| `sourcing_notification_events` | Unique, PII-free, transactional new-request integration event |

Constraints cover allowed statuses/sources, phone format, lengths, quantities/budgets, image metadata and relationships. Indexes cover request code, status/date, user/date, assignee/date, source/date, expiry, images/history and foreign keys. SQL uses bound arguments, whitelisted sort/filter choices and bounded pages. Generated public database types came from the isolated migrated PostgreSQL schema and are checked by the production build.

The second migration adds active identity checks for direct RPC callers, including banned staff and soft-deleted customers, and completes foreign-key indexes. No existing business tables or role assignments were rewritten. The administrator role receives the seven new capabilities; other existing roles receive none automatically.

Operator commands:

```sh
npm run db:sourcing:plan
npm run db:sourcing:apply
```

The operator checks the configured staging project, TLS CA, migration prerequisites and function/table access. Planning rolls back. Applying records the actual migration statements/version. See `artifacts/sourcing/migration-plan.json` and `migration-apply.json`. No database reset was used.

## 5. Private upload architecture

1. Validate normalized form data and create/resume an account/session-bound upload intent using a stable UUID submission key.
2. Send each original image to the controlled, same-origin Node upload route. Stream reads enforce 5 MB even without `Content-Length`.
3. Validate declared MIME **and decoded image content**. Only static JPEG, PNG and WebP are accepted; unsafe SVG, executable/corrupt/mismatched content and animation are rejected. Decode is capped at 40 megapixels and 12,000 pixels per dimension.
4. Rotate, strip metadata/GPS and encode to WebP with dimensions capped at 4,000 pixels. Use generated UUID object names under the intent prefix; never use original filenames as paths.
5. Upload privately, then stage validated metadata under a locked, owned intent. Metadata insertion enforces five images and the configured total original byte limit. Retries cannot attach another intent's objects.
6. Finalize in one PostgreSQL transaction: lock intent, check hash/ownership/expiry, validate chosen image IDs, insert request, attach metadata, add initial public activity and one integration event. Retrying finalization returns the existing request.

Bucket: `sourcing-request-images`, private, WebP-only, maximum processed object size 5 MB. It is separate from public product images. Restrictive Storage policies fence browser roles from its CRUD operations, even if a broader media policy is later added.

Authorized image routes issue 60-second signed URLs with private/no-store responses; both finalized and staged previews verify the current owner/session or explicit staff image permission. Private previews bypass the public Next image optimizer. Reference URLs are never fetched or scraped.

Storage operations and PostgreSQL do **not** share a transaction. Failed linking attempts remove their own newly uploaded object where possible. The cleanup worker handles crashes/orphans at that boundary.

## 6. Security and authorization

Capabilities: `sourcing.read`, `sourcing.assign`, `sourcing.manage`, `sourcing.status.update`, `sourcing.notes.read`, `sourcing.notes.manage`, `sourcing.images.read`.

Staff operations require `admin.access`, `sourcing.read`, the action-specific capability and an active identity. Assignment eligibility additionally requires `sourcing.manage`; an arbitrary customer cannot be assigned. Warehouse roles are unchanged. Customer contact access is never inferred from user-editable metadata.

Every new table has RLS enabled, browser writes are fenced, and table grants are narrowly scoped. Browser roles have no direct private-table SELECT grant, including internal notes. Customer data is returned through shaped, owner-checked RPC DTOs rather than exposing the underlying request row. Public timelines exclude internal notes, staff identities, fingerprints, assignment IDs and arbitrary activity metadata.

Authenticated Admin wrappers are invoker functions; private definer implementations use empty `search_path`, qualified objects, explicit permission/identity checks and restricted execution grants. Guest transport/finalization functions are invoker functions executable only by the server service role. Actor IDs come from verified server identity, never frontend payloads.

Existing persistent PostgreSQL rate limiting is reused for IP and browser session: resume 60/minute, begin 20/hour, finalization/removal 40/hour and uploads 60/hour. Authorized image requests are bounded at 120/minute. Origins, JSON sizes, upload body sizes, query lengths and server configuration are validated. Contact data is not logged in application errors, analytics or notification events. No new analytics platform was added; this checkout has no existing event platform.

## 7. Status transition rules

| Current | Allowed next |
| --- | --- |
| `new` | `reviewing`, `cancelled` |
| `reviewing` | `sourcing`, `unavailable`, `cancelled` |
| `sourcing` | `quoted`, `unavailable`, `cancelled` |
| `quoted` | `accepted`, `sourcing`, `cancelled` |
| `accepted` | `closed`, `sourcing`, `cancelled` |
| `unavailable`, `cancelled`, `closed` | none |

Cancellation/unavailable and returns from quoted/accepted to sourcing require at least a five-character reason. Terminal transitions require explicit confirmation. Terminal requests cannot be reopened in P0. Quoted and accepted record outcomes of external discussions; accepted is not an order or payment obligation.

## 8. Notification integration

There is **no existing internal Notification Center or Realtime notification feed** in this checkout. P0 therefore implements the requested fallback: a persistent, permission-protected new-request aggregate in the existing Admin navigation. It is loaded server-side and refreshed every minute while visible, plus on window focus. Timers/listeners are cleaned up.

One PII-free `sourcing_request_created` event is committed with each finalized request, uniquely keyed by request ID, with Vietnamese title/description and authorized Admin href. It contains no phone, email or image URL. A future Notification Center can consume this event; no unrelated users receive data, and no parallel notification service was introduced. Per-recipient delivery/read receipts remain an integration dependency until that Center exists.

## 9. Configuration, cleanup and retention

Existing server Supabase credentials, `MACHMO_ENV`, matching expected project ref/site origin, long `MACHMO_GUEST_SIGNING_KEY` and production trusted-IP reverse-proxy configuration remain required. Never expose privileged credentials through `NEXT_PUBLIC_` variables. Hosted deployments require HTTPS and trusted headers stripped/set by the actual proxy.

Optional configuration in `.env.example`:

```dotenv
SOURCING_MAX_QUANTITY=1000000
SOURCING_MAX_UPLOAD_BYTES=20971520
```

Total original image bytes default to 20 MB (bounded at 25 MB); the hard per-image maximum is 5 MB and maximum count is five. Hosts/proxies must accept the upload route's 5 MB request body. The shop Zalo link uses `ZALO_SUPPORT_URL`, shared with the storefront and VietQR; the action is hidden when absent/invalid. No new Zalo identity was invented.

Cleanup worker:

```sh
npm run jobs:sourcing-cleanup
npm run jobs:sourcing-cleanup -- --apply
```

Default is a read-only plan. `--apply` uses Storage APIs to delete expired-intent objects and older unreferenced objects, then removes only unfinalized expired intent rows. It never directly deletes Storage catalog rows or finalized attachments. It claims up to 100 intents and considers up to 500 older orphan objects per run; rerun/schedule hourly until drained. Failed Storage work remains retryable.

**An external scheduler has not been configured by this change.** Schedule the worker in the deployment environment with server-only credentials. Intent expiry is 24 hours; signed image URLs last 60 seconds; guest browser receipts follow the existing 30-day cookie. Finalized customer requests/notes are not automatically purged: the operator must apply the shop's chosen retention/deletion process. The privacy page now explicitly describes sourcing contact/image processing.

## 10. Actual verification and artifacts

Executed results:

- Node suite: **102 passing, zero failed**.
- Isolated sourcing PostgreSQL: **13 passing integration groups**, including direct REST-role denial, account A/B isolation, guest proofs, image ownership/count, notes deduplication/privacy, banned/deleted actors, status reasons/terminal guards, stale assignment versions and concurrent finalization.
- Existing OMS database regression suite: **74 passing checks**, covering payments, order operations, packing, concurrency and email-claim behavior.
- Browser integration: **12 passing flow checks**, **22 responsive checks**, **7 Axe WCAG A/AA scans**, **zero browser runtime/hydration errors**. This report combines completed checks and a focused continuation for refresh recovery and remaining states; it does not claim every stage was one uninterrupted run.
- Carousel: **5 passing interaction checks** for timer, hover, focus, visibility, native touch and reduced motion. Mobile height matches the original at 297 px in the measured 390 px viewport.
- Additional actual two-image Storage/gallery review verifies both image navigation and long technical content, with populated desktop/mobile Admin screenshots.
- `npm run typecheck`: passed. `npm run lint`: zero errors, two pre-existing `<img>` warnings in the existing Admin product preview/table.
- Optimized production build: passed, with the new dynamic customer/Admin/API routes included.
- Supabase security advisor against the isolated migrated database: **No issues found**.

Widths checked: **1920, 1440, 1280, 1024, 768, 390 and 360 px**. Existing Admin width transitions are allowed to settle before measuring overflow. Captured UI was inspected and issues fixed: hero height growth, hidden file-input overflow, small muted-text contrast, missing file-input label and receipt-cookie initialization races.

Screenshots/reports live in `artifacts/sourcing/`:

| UI | Screenshot |
| --- | --- |
| Original hero | `home-original-1440.png` |
| Sourcing hero | `home-sourcing-1440.png`, `home-sourcing-mobile.png` |
| Empty autocomplete | `search-empty.png` |
| Desktop/mobile service page | `sourcing-1440.png`, `sourcing-390.png`, `sourcing-360.png` |
| Upload preview | `upload-preview.png` |
| Validation | `form-validation.png` |
| Success | `submission-success.png` |
| Customer history/detail | `customer-history.png`, `customer-request-detail.png` |
| Admin list | `admin-list.png`, `admin-list-mobile.png` |
| Admin detail | `admin-detail.png`, `admin-detail-390.png`, `admin-detail-360.png` |
| Private gallery | `admin-reference-gallery.png` |

All screenshot contacts/requests are isolated automated test fixtures. The fixture identities, role assignments, requests, images and intents were removed afterward; `fixture-cleanup.json` records the final cleanup. Screenshots are historical evidence, not live test records.

Useful commands:

```sh
npm test
npm run typecheck
npm run lint
npm run db:orders:setup-test
npm run test:sourcing:db
MACHMO_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:56332/postgres npm run test:orders:db
npm run test:sourcing:carousel
npm run test:sourcing:browser -- --staging-fixtures
npm run build
```

Browser fixture tests explicitly require staging plus a local Next.js origin and clean up in `finally`; they cannot run against production. The isolated SQL harness uses port 56332; no hosted database reset is performed. Browser loading/error/matching-result transport fixtures exist only in the test script, not runtime application code.

## 11. Performance observations and limits

At 1440 px the original and final measured hero rectangles are both **1126 × 340 px**, with the original category rail position retained. At 390 px the final carousel and original-only hero both measure **297 px high**. The first slide stays server-rendered and only the small controller logic hydrates; the local SVG adds no second-image request or new dependency.

Development samples recorded LCP 2240 ms / CLS 0 before and LCP 1100 ms / CLS 0 in the final stored sample. These are **observations, not a controlled performance improvement claim**: development compilation/cache conditions and live catalog contents changed, and the staging catalog was empty at final inspection. A controlled production Lighthouse/Web Vitals comparison on the same populated catalog is still required before making a production performance claim.

No external host deployment, scheduler installation, per-recipient Notification Center, native iOS/Safari hardware check, manual screen-reader session or exhaustive browser automation of every existing checkout journey is claimed. Existing unit/OMS regressions and the actual build ran; real transfer/provider behavior remains outside automated tests.

## 12. Changed file inventory

The inventory below lists implementation/configuration/test changes; screenshot/report files are grouped under `artifacts/sourcing/` above.

- `.env.example`
- `docs/product-sourcing.md`
- `package.json`
- `scripts/apply-sourcing-migration.mjs`
- `scripts/cleanup-sourcing-uploads.mjs`
- `scripts/test-sourcing-db.mjs`
- `scripts/validate-sourcing-carousel.mjs`
- `scripts/validate-sourcing.mjs`
- `src/app/(storefront)/account/orders/page.tsx`
- `src/app/(storefront)/account/profile/page.tsx`
- `src/app/(storefront)/account/sourcing/[id]/page.tsx`
- `src/app/(storefront)/account/sourcing/error.tsx`
- `src/app/(storefront)/account/sourcing/loading.tsx`
- `src/app/(storefront)/account/sourcing/page.tsx`
- `src/app/(storefront)/privacy/page.tsx`
- `src/app/(storefront)/sourcing/error.tsx`
- `src/app/(storefront)/sourcing/layout.tsx`
- `src/app/(storefront)/sourcing/loading.tsx`
- `src/app/(storefront)/sourcing/page.tsx`
- `src/app/(storefront)/sourcing/requests/[id]/page.tsx`
- `src/app/(storefront)/sourcing/success/[id]/page.tsx`
- `src/app/admin/admin.css`
- `src/app/admin/layout.tsx`
- `src/app/admin/sourcing/[id]/not-found.tsx`
- `src/app/admin/sourcing/[id]/page.tsx`
- `src/app/admin/sourcing/error.tsx`
- `src/app/admin/sourcing/layout.tsx`
- `src/app/admin/sourcing/loading.tsx`
- `src/app/admin/sourcing/page.tsx`
- `src/app/admin/sourcing/sourcing.css`
- `src/app/api/admin/sourcing/route.ts`
- `src/app/api/search/route.ts`
- `src/app/api/sourcing/images/[id]/route.ts`
- `src/app/api/sourcing/route.ts`
- `src/app/api/sourcing/staged-images/[id]/route.ts`
- `src/app/api/sourcing/uploads/route.ts`
- `src/components/admin/admin-shell.tsx`
- `src/components/admin/sourcing/new-indicator.tsx`
- `src/components/admin/sourcing/request-detail.tsx`
- `src/components/admin/sourcing/request-list.tsx`
- `src/components/auth/account-menu.tsx`
- `src/components/category-drawer.tsx`
- `src/components/home/hero-carousel.css`
- `src/components/home/hero-carousel.tsx`
- `src/components/home/hero-section.tsx`
- `src/components/primary-navigation.tsx`
- `src/components/product-illustration.tsx`
- `src/components/site-header.tsx`
- `src/components/sourcing/artwork.tsx`
- `src/components/sourcing/gallery.tsx`
- `src/components/sourcing/request-details.tsx`
- `src/components/sourcing/request-form.tsx`
- `src/components/sourcing/search.css`
- `src/components/sourcing/search.tsx`
- `src/components/sourcing/shared.tsx`
- `src/components/sourcing/sourcing.css`
- `src/components/sourcing/success.tsx`
- `src/components/sourcing/uploader.tsx`
- `src/lib/auth/permissions.ts`
- `src/lib/sourcing/image-processing.ts`
- `src/lib/sourcing/model.ts`
- `src/lib/sourcing/server.ts`
- `src/lib/supabase/database.types.ts`
- `supabase/migrations/20261206140726_product_sourcing_p0.sql`
- `supabase/migrations/20261206154821_sourcing_actor_hardening.sql`
- `tests/auth.test.mjs`
- `tests/order-migrations.test.mjs`
- `tests/sourcing.test.mjs`
