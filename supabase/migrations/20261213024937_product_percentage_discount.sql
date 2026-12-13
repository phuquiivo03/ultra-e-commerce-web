begin;

alter table public.products add column discount_percent smallint not null default 0
  constraint products_discount_percent_valid check (discount_percent between 0 and 100);
comment on column public.products.discount_percent is
  'Direct product percentage discount on each variant or quantity-tier unit price; round to VND before quantity. Order discounts remain separate for vouchers.';

-- Preserve the aggregate save's locking, variant handling, tags and audit checks.
do $$
declare definition text;
begin
  select pg_get_functiondef('private.admin_save_product(uuid,timestamptz,jsonb,jsonb)'::regprocedure) into definition;
  if position('  product_tags text[];' in definition) = 0
    or position('      tags = coalesce(product_tags, tags),' in definition) = 0
    or position('mpn, tags, category_id' in definition) = 0
    or position('coalesce(product_tags, ''{}''::text[]), nullif' in definition) = 0
    or position('  perform private.acquire_catalog_lock();' in definition) = 0
    or position('    old_product := jsonb_build_object' in definition) = 0 then
    raise exception 'ADMIN_PRODUCT_DISCOUNT_DEFINITION_DRIFT';
  end if;
  definition := replace(definition, '  product_tags text[];', '  product_tags text[]; product_discount numeric;');
  definition := replace(definition, '  perform private.acquire_catalog_lock();', $patch$
  if p_product ? 'discount_percent' then
    if jsonb_typeof(p_product->'discount_percent') is distinct from 'number' then
      raise exception 'INVALID_PRODUCT_DISCOUNT' using errcode = '22023';
    end if;
    product_discount := (p_product->>'discount_percent')::numeric;
    if product_discount <> trunc(product_discount) or product_discount not between 0 and 100 then
      raise exception 'INVALID_PRODUCT_DISCOUNT' using errcode = '22023';
    end if;
  end if;
  if pid is null and coalesce(product_discount, 0) <> 0
    and not public.has_permission('products.pricing.manage') then
    raise exception 'FORBIDDEN_PRICING' using errcode = '42501';
  end if;
  perform private.acquire_catalog_lock();$patch$);
  definition := replace(definition, '    old_product := jsonb_build_object', $patch$
    if product_discount is not null and product_discount <> current_product.discount_percent
      and not public.has_permission('products.pricing.manage') then
      raise exception 'FORBIDDEN_PRICING' using errcode = '42501';
    end if;
    old_product := jsonb_build_object$patch$);
  definition := replace(definition, '      tags = coalesce(product_tags, tags),',
    '      tags = coalesce(product_tags, tags), discount_percent = coalesce(product_discount, discount_percent),');
  definition := replace(definition, 'mpn, tags, category_id', 'mpn, tags, discount_percent, category_id');
  definition := replace(definition, 'coalesce(product_tags, ''{}''::text[]), nullif',
    'coalesce(product_tags, ''{}''::text[]), coalesce(product_discount, 0), nullif');
  definition := replace(definition, '''tags'', current_product.tags)',
    '''tags'', current_product.tags, ''discount_percent'', current_product.discount_percent)');
  definition := replace(definition, '''tags'',tags) from public.products',
    '''tags'',tags,''discount_percent'',discount_percent) from public.products');
  execute definition;
end $$;

-- Catalog filtering, sorting, facets and summary prices all use payable prices.
do $$
declare definition text;
begin
  select pg_get_functiondef('public.catalog_search(text,jsonb,text,text,integer,integer)'::regprocedure) into definition;
  if position('v.price,v.stock' in definition) = 0 then raise exception 'CATALOG_DISCOUNT_DEFINITION_DRIFT'; end if;
  definition := replace(definition, 'v.price,v.stock', 'round(v.price * (100 - p.discount_percent) / 100) price,v.stock');
  execute definition;

  select pg_get_functiondef('public.recompute_product_stats(uuid)'::regprocedure) into definition;
  if position('min(price)' in definition) = 0 or position('max(price)' in definition) = 0 then
    raise exception 'PRODUCT_STATS_DISCOUNT_DEFINITION_DRIFT';
  end if;
  definition := replace(definition, 'min(price)', 'min(round(price * (100 - p.discount_percent) / 100))');
  definition := replace(definition, 'max(price)', 'max(round(price * (100 - p.discount_percent) / 100))');
  execute definition;
end $$;

-- Keep summary prices correct even when only the product's discount changes.
create function private.set_product_discount_prices() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  select min(round(v.price * (100 - new.discount_percent) / 100)),
    max(round(v.price * (100 - new.discount_percent) / 100))
  into new.price_from, new.price_to
  from public.product_variants v where v.product_id = new.id and v.is_active;
  return new;
end $$;
create trigger product_discount_prices before update of discount_percent on public.products
  for each row when (old.discount_percent is distinct from new.discount_percent)
  execute function private.set_product_discount_prices();
revoke all on function private.set_product_discount_prices() from public, anon, authenticated, service_role;

-- Apply exactly once in both the expected-total check and immutable order lines.
-- The order-level discount stays available for a later voucher implementation.
do $$
declare definition text; needle text := ' into item_price;';
begin
  select pg_get_functiondef('private.create_order_before_vietqr(jsonb,uuid,text,text,boolean)'::regprocedure) into definition;
  if (length(definition) - length(replace(definition, needle, ''))) / length(needle) <> 2 then
    raise exception 'CHECKOUT_DISCOUNT_DEFINITION_DRIFT';
  end if;
  definition := replace(definition, needle,
    ' into item_price; item_price := round(item_price * (100 - p.discount_percent) / 100);');
  execute definition;
end $$;

notify pgrst, 'reload schema';
commit;
