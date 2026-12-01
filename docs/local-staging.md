# Local Next.js using shared Supabase staging

The active `.env.local` connects Next.js to the same Supabase Cloud staging project as the hosted staging profile: `sumcrmxjwtsukqdsiaoy`. It no longer points at the local Supabase API. No catalog was imported again, and no schema, inventory or orders were changed by this setup.

## Start

```sh
npm run dev
```

Open `http://localhost:3000` or `http://127.0.0.1:3000`. The development command binds to `127.0.0.1`. The workspace dev server was restarted with this configuration. Docker/Supabase local is not required for the application; existing local containers/data were retained.

Catalog edits, real test orders, stock movements, favorites and reviews created through this app use the shared staging database. They are not a separate local copy. Guest cookies are host-specific; the local signing key is separate from the hosted signing key.

## Runtime policy

`.env.local` has the Cloud URL, publishable key, server key and expected project ref, with these local settings:

```dotenv
NEXT_PUBLIC_CATALOG_SOURCE=database
MACHMO_ENV=staging
MACHMO_SITE_ORIGIN=http://localhost:3000
MACHMO_TRUSTED_IP_HEADER=
MACHMO_LOCAL_DEVELOPMENT=true
```

The server still verifies the Cloud project ref and normal authorization/RLS/RPC rules. The local HTTP policy activates only for `NODE_ENV=development`, staging, explicit opt-in, a loopback HTTP origin and a runtime outside Vercel. It accepts loopback aliases only on the configured protocol/port. If changing the dev port, change `MACHMO_SITE_ORIGIN` to the same port before restarting.

This policy uses an HttpOnly `machmo_guest` cookie for localhost and one loopback rate-limit identity; forwarded IP headers supplied by a client are ignored. Foreign origins/protocols/ports remain rejected. In a production build or on Vercel the flag cannot enable this policy: hosted requests still need the trusted proxy header and use the Secure HttpOnly `__Host-machmo_guest` cookie. The hosted `.env.vercel.staging` file was not changed and does not include the development flag.

Use `npm run dev` for this HTTP profile. A local `next start` uses production security policy and needs an appropriate hosted/HTTPS configuration rather than the local HTTP overrides.

## Verification

- 36 unit tests passed, including local-runtime opt-in and production/Vercel exclusion cases.
- ESLint and TypeScript checks passed.
- 11 browser/API checks passed against the running localhost dev server and Cloud: catalog/PDP, Buy Now, shipping, HttpOnly cookie persistence, both loopback aliases, denied foreign origins, ignored spoofed forwarding headers and a rejected unavailable variant.
- Order count, variant count and total stock were unchanged by verification. New test rate-limit buckets were removed.
- A fresh production build passed. With the development flag deliberately present, the production server rejected localhost origin and missing proxy IP, accepted the hosted origin with a simulated trusted proxy header, and issued the Secure host cookie. All 27 production browser JS/map chunks were scanned for private values with no matches.

Evidence: `artifacts/database/local-staging-setup.json`, `local-staging-browser.json`, `local-staging-production-guard.json` and `local-staging-{unit,lint,types,build}.log`. The browser screenshot is `artifacts/database/ui/local-staging-checkout.png`.

## Restore the isolated local database profile

The original `.env.local` was saved at the private ignored path recorded as `backupPath` in `artifacts/database/local-staging-setup.json`. Stop the current dev server, copy that file back to `.env.local`, start the existing `machmo-v2-local` Supabase stack, and run `npm run dev` again. The original database volume was not removed or reset.

Local schema/audit/seed/integration commands retain their existing target guards. They were not redirected to Cloud by this app configuration; do not remove those guards to run destructive suites on shared staging.
