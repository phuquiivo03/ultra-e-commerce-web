begin;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name ~ '^[a-z][a-z0-9_]*$'),
  description text not null default '',
  created_at timestamptz not null default now()
);
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name ~ '^[a-z][a-z0-9_.]*$'),
  description text not null default '',
  created_at timestamptz not null default now()
);
create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);
create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id) on delete set null,
  primary key (user_id, role_id)
);
create index role_permissions_permission_idx on public.role_permissions(permission_id);
create index user_roles_role_idx on public.user_roles(role_id);
create index user_roles_assigned_by_idx on public.user_roles(assigned_by);

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;

-- Remove Supabase default grants, including service_role defaults. Role management
-- is an operator SQL operation until a separately reviewed management API exists.
revoke all on public.roles, public.permissions, public.role_permissions, public.user_roles
  from public, anon, authenticated, service_role;
grant select on public.roles, public.permissions, public.role_permissions, public.user_roles
  to authenticated;

-- The static permission matrix is readable to signed-in users; assignments are private.
create policy roles_read on public.roles for select to authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_roles_read_fence on public.user_roles as restrictive for select to authenticated
  using (user_id = (select auth.uid()));
-- Even an accidentally added permissive policy cannot enable client writes.
do $$
declare relation text;
begin
  foreach relation in array array['roles', 'permissions', 'role_permissions', 'user_roles'] loop
    execute format('create policy rbac_no_insert on public.%I as restrictive for insert to anon, authenticated with check (false)', relation);
    execute format('create policy rbac_no_update on public.%I as restrictive for update to anon, authenticated using (false) with check (false)', relation);
    execute format('create policy rbac_no_delete on public.%I as restrictive for delete to anon, authenticated using (false)', relation);
  end loop;
end $$;

insert into public.roles(name, description) values
  ('admin', 'Full administrative access'),
  ('product_manager', 'Catalog content, publication and media; no pricing, inventory or role administration'),
  ('inventory_manager', 'Inventory management and product reading only')
on conflict (name) do nothing;

insert into public.permissions(name, description) values
  ('admin.access', 'Enter the administrative area'),
  ('products.read', 'Read administrative product data'),
  ('products.create', 'Create draft products'),
  ('products.update', 'Edit product content; excludes pricing, publication and inventory'),
  ('products.publish', 'Publish verified products'),
  ('products.hide', 'Hide products from the storefront'),
  ('products.duplicate', 'Duplicate product content into a draft'),
  ('products.delete', 'Delete products'),
  ('products.pricing.manage', 'Manage variant prices, comparison prices and quantity tiers'),
  ('inventory.manage', 'Manage stock quantities'),
  ('categories.manage', 'Manage catalog categories'),
  ('brands.manage', 'Manage brands'),
  ('specifications.manage', 'Manage specification definitions'),
  ('media.manage', 'Manage catalog images and documents'),
  ('roles.manage', 'Manage administrative roles and permission mappings')
on conflict (name) do nothing;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.name = 'admin' and p.name in (
  'admin.access', 'products.read', 'products.create', 'products.update',
  'products.publish', 'products.hide', 'products.duplicate', 'products.delete',
  'products.pricing.manage', 'inventory.manage', 'categories.manage',
  'brands.manage', 'specifications.manage', 'media.manage', 'roles.manage'
)) or (r.name = 'product_manager' and p.name in (
  'admin.access', 'products.read', 'products.create', 'products.update',
  'products.publish', 'products.hide', 'products.duplicate', 'categories.manage',
  'brands.manage', 'specifications.manage', 'media.manage'
)) or (r.name = 'inventory_manager' and p.name in (
  'admin.access', 'products.read', 'inventory.manage'
))
on conflict (role_id, permission_id) do nothing;

-- No arbitrary user parameter, metadata, or JWT role claims. Invoker security
-- retains RLS; the explicit identity predicate also holds inside trusted code.
create function public.has_permission(p_permission text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = (select auth.uid()) and p.name = p_permission
  );
$$;
revoke all on function public.has_permission(text) from public, anon, authenticated, service_role;
grant execute on function public.has_permission(text) to authenticated;

-- Existing catalog writes remain closed to browser roles, including admins.
-- Only this narrowly scoped, identity-checked publisher crosses that boundary.
-- private is not an exposed Data API schema; all previous private helpers have
-- explicit EXECUTE revocations in catalog_v2.
grant usage on schema private to authenticated;
create function private.publish_product(p_product_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null
    or not public.has_permission('admin.access')
    or not public.has_permission('products.publish') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  -- Match the existing lock order (catalog mutex before product row).
  perform private.acquire_catalog_lock();
  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and data_verified) then
    raise exception 'PRODUCT_DATA_NOT_VERIFIED' using errcode = '23514';
  end if;
  update public.products set status = 'active' where id = p_product_id;
  -- Validate here as well as through the existing deferred catalog triggers.
  perform private.validate_product(p_product_id);
end $$;
revoke all on function private.publish_product(uuid) from public, anon, authenticated, service_role;
grant execute on function private.publish_product(uuid) to authenticated;

create function public.publish_product(p_product_id uuid) returns void
language sql security invoker set search_path = '' as $$
  select private.publish_product(p_product_id);
$$;
revoke all on function public.publish_product(uuid) from public, anon, authenticated, service_role;
grant execute on function public.publish_product(uuid) to authenticated;

comment on function public.has_permission(text) is
  'Checks current auth.uid() against live RBAC assignments; never cache across requests.';
comment on function public.publish_product(uuid) is
  'Authenticated, permission-checked publication only; cannot change prices, stock or content.';

notify pgrst, 'reload schema';
commit;
