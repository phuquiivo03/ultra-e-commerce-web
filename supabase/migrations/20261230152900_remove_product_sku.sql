begin;

-- Keep the existing permissions, validation, locking and audit rules.
do $$
declare definition text;
begin
  select pg_get_functiondef('private.admin_save_product(uuid,timestamptz,jsonb,jsonb)'::regprocedure) into definition;
  definition := replace(definition, $old$    or nullif(btrim(p_product->>'sku'), '') is null
$old$, '');
  definition := replace(definition, $old$'sku', current_product.sku, $old$, '');
  definition := replace(definition, $old$ sku = upper(btrim(p_product->>'sku')),$old$, '');
  definition := replace(definition, 'name, sku, slug', 'name, slug');
  definition := replace(definition, $old$ upper(btrim(p_product->>'sku')),$old$, '');
  definition := replace(definition, $old$sku = upper(btrim(variant->>'sku')), $old$, '');
  definition := replace(definition, 'product_id,name,sku,mpn', 'product_id,name,mpn');
  definition := replace(definition, $old$, upper(btrim(variant->>'sku')),$old$, ',');
  definition := replace(definition, $old$'sku',sku,$old$, '');
  definition := replace(definition, 'PRODUCT_OR_VARIANT_SKU_OR_SLUG_EXISTS', 'PRODUCT_SLUG_EXISTS');
  if definition ~* 'sku' then raise exception 'ADMIN_PRODUCT_SKU_DEFINITION_DRIFT'; end if;
  execute definition;

  select pg_get_functiondef('public.catalog_search(text,jsonb,text,text,integer,integer)'::regprocedure) into definition;
  definition := replace(definition, 'p.name,p.sku,p.mpn', 'p.name,p.mpn');
  definition := replace(definition, 'v.id variant_id,v.sku variant_sku,v.mpn', 'v.id variant_id,v.mpn');
  definition := replace(definition, 'lower(c.sku),lower(c.mpn),lower(c.variant_sku),lower(c.variant_mpn)', 'lower(c.mpn),lower(c.variant_mpn)');
  definition := replace(definition, 'greatest(extensions.similarity(c.name,p_query),extensions.similarity(c.sku,p_query),coalesce(extensions.similarity(c.variant_sku,p_query),0))', 'extensions.similarity(c.name,p_query)');
  definition := replace(definition, ' or c.sku operator(extensions.%) p_query or c.variant_sku operator(extensions.%) p_query', '');
  if definition ~* 'sku' then raise exception 'CATALOG_SEARCH_SKU_DEFINITION_DRIFT'; end if;
  execute definition;

  select pg_get_functiondef('private.admin_product_export()'::regprocedure) into definition;
  definition := replace(definition, 'variant_sku', 'variant_id');
  definition := replace(definition, 'v.sku as variant_id', 'v.id as variant_id');
  definition := replace(definition, 'p.name, c.name, v.name, v.sku,', 'p.name, c.name, v.name,');
  definition := replace(definition, 'order by p.name, p.id, v.sku', 'order by p.name, p.id, v.id');
  if definition ~* 'sku' then raise exception 'PRODUCT_EXPORT_SKU_DEFINITION_DRIFT'; end if;
  execute definition;

  -- Only the legacy order result reads sku_snapshot. New order lines leave it null.
  select pg_get_functiondef('private.create_order_before_vietqr(jsonb,uuid,text,text,boolean)'::regprocedure) into definition;
  definition := replace(definition, 'sku text, quantity int, unit_price numeric)', 'quantity int, unit_price numeric)');
  definition := replace(definition, 'variant_name,sku_snapshot,price,quantity', 'variant_name,price,quantity');
  definition := replace(definition, 'line.variant_name,line.sku,line.unit_price', 'line.variant_name,line.unit_price');
  if definition ~* 'sku' then raise exception 'CREATE_ORDER_SKU_DEFINITION_DRIFT'; end if;
  execute definition;

  -- Changing a function's table return type requires replacing the function.
  select pg_get_functiondef('private.checkout_price_lines(jsonb,boolean)'::regprocedure) into definition;
  definition := replace(definition, 'sku text, quantity integer', 'quantity integer');
  definition := replace(definition, 'v.name,v.sku,line.qty', 'v.name,line.qty');
  if definition ~* 'sku' then raise exception 'CHECKOUT_LINES_SKU_DEFINITION_DRIFT'; end if;
  drop function private.checkout_price_lines(jsonb,boolean);
  execute definition;
end $$;
revoke all on function private.checkout_price_lines(jsonb,boolean) from public,anon,authenticated,service_role;

create or replace function private.guard_order_snapshot() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.product_id is null or new.price < 0 or new.quantity < 1 then
    raise exception 'ORDER_SNAPSHOT_REQUIRED';
  end if;
  return new;
end $$;

-- Preserve the existing projection and RLS behavior of the public view.
do $$
declare
  definition text := pg_get_viewdef('public.product_listings'::regclass);
  service_privileges text;
begin
  select string_agg(privilege_type, ', ') into service_privileges
  from pg_class c cross join lateral aclexplode(c.relacl) acl
  where c.oid = 'public.product_listings'::regclass and acl.grantee = 'service_role'::regrole;
  definition := replace(definition, 'p.sku,', '');
  if definition ~* '\msku\M' then raise exception 'PRODUCT_LISTINGS_SKU_DEFINITION_DRIFT'; end if;
  drop view public.product_listings;
  execute 'create view public.product_listings with (security_invoker = true) as ' || definition;
  revoke all on public.product_listings from public,anon,authenticated,service_role;
  grant select on public.product_listings to anon,authenticated;
  if service_privileges is not null then
    execute 'grant ' || service_privileges || ' on public.product_listings to service_role';
  end if;
end $$;

alter table public.products drop column sku;
alter table public.product_variants drop column sku;

notify pgrst, 'reload schema';
commit;
