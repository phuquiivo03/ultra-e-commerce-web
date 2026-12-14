# Supabase RBAC setup

The Cloud Supabase database is the authorization source of truth. The migration creates `roles`, `permissions`, `role_permissions` and `user_roles` in `public`, enables RLS on each, and grants authenticated users read-only access to the role and permission catalog. A user can read only their own assignments. Client writes, including assignments by admins, are denied by table grants and restrictive RLS. Role administration stays an operator SQL task until a separately reviewed management API is built.

`public.has_permission(text)` uses the current `auth.uid()` and live table mappings. It takes no user ID, ignores both user-editable and app metadata, and does not rely on JWT role claims. Permission revocation or mapping changes take effect on the next database call.

| Role | Exact permissions |
| --- | --- |
| `admin` | `admin.access`, `products.read`, `products.create`, `products.update`, `products.publish`, `products.hide`, `products.duplicate`, `products.delete`, `products.pricing.manage`, `inventory.manage`, `categories.manage`, `brands.manage`, `specifications.manage`, `media.manage`, `roles.manage` |
| `product_manager` | `admin.access`, `products.read`, `products.create`, `products.update`, `products.publish`, `products.hide`, `products.duplicate`, `categories.manage`, `brands.manage`, `specifications.manage`, `media.manage` |
| `inventory_manager` | `admin.access`, `products.read`, `inventory.manage` |

`products.update` excludes price, publication state and inventory. Existing browser roles have no direct catalog write grants. Product publication goes through a narrow authenticated RPC which independently checks the current identity and both `admin.access` and `products.publish` inside the mutation. The existing verified-product and catalog integrity checks still apply. Storage objects remain fenced by the existing restrictive Storage policies; future media and inventory administration must use server handlers that verify the corresponding permission before a narrowly scoped privileged write.

The Next.js server DAL in `src/lib/auth/authorization.ts` exposes `requireAuthenticatedUser()`, `requireAdminAccess()`, `hasPermission(permission)`, and `requirePermission(permission)`. `requireAdminPage()` redirects anonymous visitors to the existing Google sign-in page and returns Next.js 403 for signed-in users without `admin.access`. Admin pages recheck access at each data entry point. Route handlers and future server actions must call `requirePermission` themselves; presentation checks never replace server-side checks or the database guard. Existing customer sign-in, onboarding, checkout and storefront access are unchanged.

## Apply to Cloud dev or staging

Local uses the dedicated Cloud dev profile in `.env.local`. Staging uses the complete `.env.staging` operator profile, selected with `MACHMO_ENV_FILE=.env.staging`; these files no longer need to point to the same project. See [database environments](database-environments.md). `cloudEnvironment()` verifies the configured project reference and URL before it will open a verified-TLS database connection. These scripts use the selected Cloud Postgres database directly; they do not use a local Supabase stack or Docker.

```sh
npm run db:plan
npm run db:migrate
npm run db:types:cloud
npm run db:admin:verify -- <Google-account-email-or-Auth-UUID>
```

`db:plan` lists pending migration versions without executing DDL. `db:migrate` applies the pending files in order using Supabase migration history. The older `db:rbac:plan` / `db:rbac:apply` commands remain for the original RBAC-specific rehearsal; they are not the general migration workflow. Default target is dev; prefix commands with `MACHMO_ENV_FILE=.env.staging` only when intentionally operating on staging. Neither command resets the database or copies catalog data.

## Bootstrap the first administrator

First sign in to the existing VOLT Store Google OAuth flow once so Supabase Auth creates the account. Copy the exact email or UUID from **Supabase Dashboard → Authentication → Users**. Then run:

```sh
npm run db:bootstrap-admin -- <Google-account-email-or-Auth-UUID>
npm run db:admin:verify -- <Google-account-email-or-Auth-UUID>
```

Or use the Supabase SQL Editor. Replace the placeholder with the existing Auth UUID or email and run the bootstrap file on that same SQL session:

```sql
select set_config('machmo.bootstrap_admin', '<Google-account-email-or-Auth-UUID>', false);
```

Paste the `set_config` line and the contents of [`scripts/bootstrap-admin.sql`](../scripts/bootstrap-admin.sql) into one SQL Editor execution on the same database session. The script checks both the Auth user and seeded `admin` role, inserts the mapping only once, and returns the assigned role. Missing users, ambiguous emails and missing roles are explicit SQL errors. It contains no target email or public API.

Verify or revoke administrator access with:

```sh
npm run db:admin:verify -- <Google-account-email-or-Auth-UUID>
npm run db:admin:revoke -- <Google-account-email-or-Auth-UUID>
```

Revocation removes only the `admin` assignment; other assigned roles remain. It takes effect immediately on the next server or database authorization check. Re-run `db:admin:verify` afterwards to confirm the admin role is absent.

Equivalent standalone SQL using the Auth UUID:

```sql
-- Verify
select u.id, u.email, r.name as assigned_role, ur.assigned_at, ur.assigned_by
from public.user_roles ur
join auth.users u on u.id = ur.user_id
join public.roles r on r.id = ur.role_id
where u.id = '<AUTH_USER_UUID>'::uuid
order by r.name;

-- Revoke only administrator access
delete from public.user_roles ur
using auth.users u, public.roles r
where ur.user_id = u.id
  and ur.role_id = r.id
  and u.id = '<AUTH_USER_UUID>'::uuid
  and r.name = 'admin'
returning u.id as user_id, u.email, r.name as revoked_role;
```

## Verification

`npm run test:rbac:sql` runs Cloud PostgreSQL integration checks inside one rollback-only transaction. It creates temporary Auth identities and catalog rows, exercises real Postgres RLS, grants, the live permission matrix, privilege-escalation attempts, publishing, permission and role revocation, restrictive policy defense, bootstrap idempotence, missing targets and Storage boundaries, then rolls every test row back. The script accepts only an explicitly configured dev or staging project with matching API/SQL targets. Do not run unrelated order/catalog seed or destructive suites on shared staging.
