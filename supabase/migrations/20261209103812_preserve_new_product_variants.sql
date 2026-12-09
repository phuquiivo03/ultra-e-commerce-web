begin;

-- New variants do not have IDs in the client payload. Retain the IDs returned
-- by INSERT as well as existing IDs so the removal pass cannot deactivate
-- variants created by this save and clear the generated default variant.
create or replace function private.admin_save_product(
  p_product_id uuid,
  p_expected_updated_at timestamptz,
  p_product jsonb,
  p_variants jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := p_product_id;
  saved_variant_id uuid;
  saved_variant_ids uuid[] := '{}'::uuid[];
  current_product public.products;
  current_variant public.product_variants;
  variant jsonb;
  variant_product uuid;
  variant_count int;
  default_count int;
  old_product jsonb;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if pid is null then
    if not public.has_permission('products.create') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  elsif not public.has_permission('products.update') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_product, '{}'::jsonb)) <> 'object'
    or jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_PAYLOAD' using errcode = '22023';
  end if;
  if nullif(btrim(p_product->>'name'), '') is null
    or nullif(btrim(p_product->>'sku'), '') is null
    or nullif(btrim(p_product->>'slug'), '') is null then
    raise exception 'PRODUCT_IDENTITY_REQUIRED' using errcode = '23514';
  end if;
  if coalesce(p_product->>'status', 'draft') = 'active' then
    raise exception 'PUBLISH_VIA_PUBLISH_ENDPOINT' using errcode = '42501';
  end if;
  if coalesce((p_product->>'data_verified')::boolean, false)
    and not public.has_permission('products.publish') then
    raise exception 'FORBIDDEN_VERIFICATION' using errcode = '42501';
  end if;

  perform private.acquire_catalog_lock();
  if pid is not null then
    select * into current_product from public.products where id = pid for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002'; end if;
    old_product := jsonb_build_object('id', current_product.id, 'name', current_product.name,
      'sku', current_product.sku, 'slug', current_product.slug, 'status', current_product.status,
      'category_id', current_product.category_id, 'brand_id', current_product.brand_id);
    if p_expected_updated_at is not null and current_product.updated_at <> p_expected_updated_at then
      raise exception 'PRODUCT_CONFLICT' using errcode = '40001';
    end if;
    update public.products set
      name = btrim(p_product->>'name'), sku = upper(btrim(p_product->>'sku')),
      slug = lower(btrim(p_product->>'slug')), mpn = nullif(btrim(p_product->>'mpn'), ''),
      category_id = nullif(p_product->>'category_id','')::uuid,
      brand_id = nullif(p_product->>'brand_id','')::uuid,
      selling_unit = coalesce(nullif(btrim(p_product->>'selling_unit'), ''), selling_unit),
      short_spec = nullif(btrim(p_product->>'short_spec'), ''),
      description = nullif(p_product->>'description', ''),
      specs = coalesce(p_product->'specs', '{}'::jsonb),
      package_contents = coalesce(p_product->'package_contents', '[]'::jsonb),
      technical_warnings = coalesce(p_product->'technical_warnings', '[]'::jsonb),
      datasheet_url = nullif(btrim(p_product->>'datasheet_url'), ''),
      warranty_months = greatest(coalesce((p_product->>'warranty_months')::int, 0), 0),
      is_genuine = case when p_product ? 'is_genuine' then (p_product->>'is_genuine')::boolean else is_genuine end,
      data_verified = coalesce((p_product->>'data_verified')::boolean, data_verified),
      genuineness_evidence = nullif(btrim(p_product->>'genuineness_evidence'), ''),
      is_featured = coalesce((p_product->>'is_featured')::boolean, is_featured),
      is_new = coalesce((p_product->>'is_new')::boolean, is_new),
      is_bestseller = coalesce((p_product->>'is_bestseller')::boolean, is_bestseller),
      catalog_content = coalesce(p_product->'catalog_content', catalog_content)
    where id = pid;
  else
    insert into public.products(name, sku, slug, mpn, category_id, brand_id, selling_unit,
      short_spec, description, specs, package_contents, technical_warnings, datasheet_url,
      warranty_months, is_genuine, data_verified, genuineness_evidence, is_featured, is_new, is_bestseller,
      catalog_content, status)
    values (btrim(p_product->>'name'), upper(btrim(p_product->>'sku')), lower(btrim(p_product->>'slug')),
      nullif(btrim(p_product->>'mpn'), ''), nullif(p_product->>'category_id','')::uuid,
      nullif(p_product->>'brand_id','')::uuid, coalesce(nullif(btrim(p_product->>'selling_unit'), ''), 'cái'),
      nullif(btrim(p_product->>'short_spec'), ''), nullif(p_product->>'description', ''),
      coalesce(p_product->'specs','{}'::jsonb), coalesce(p_product->'package_contents','[]'::jsonb),
      coalesce(p_product->'technical_warnings','[]'::jsonb), nullif(btrim(p_product->>'datasheet_url'), ''),
      greatest(coalesce((p_product->>'warranty_months')::int, 0), 0),
      case when p_product ? 'is_genuine' then (p_product->>'is_genuine')::boolean else null end,
      coalesce((p_product->>'data_verified')::boolean, false),
      nullif(btrim(p_product->>'genuineness_evidence'), ''),
      coalesce((p_product->>'is_featured')::boolean, false), coalesce((p_product->>'is_new')::boolean, false),
      coalesce((p_product->>'is_bestseller')::boolean, false), coalesce(p_product->'catalog_content','{}'::jsonb), 'draft')
    returning id into pid;
  end if;

  select count(*) into variant_count from jsonb_array_elements(p_variants);
  select count(*) into default_count from jsonb_array_elements(p_variants) x
    where coalesce((x->>'is_default')::boolean, false);
  if variant_count > 0 and default_count > 1 then
    raise exception 'MULTIPLE_DEFAULT_VARIANTS' using errcode = '23514';
  end if;
  update public.product_variants set is_default = false
    where product_id = pid;

  for variant in select value from jsonb_array_elements(p_variants) loop
      saved_variant_id := nullif(variant->>'id','')::uuid;
    if saved_variant_id is not null then
      select * into current_variant from public.product_variants where id=saved_variant_id for update;
      variant_product := current_variant.product_id;
      if variant_product is distinct from pid then raise exception 'VARIANT_PRODUCT_MISMATCH' using errcode='23514'; end if;
      if current_variant.price is distinct from greatest((variant->>'price')::numeric, 0)
        and not public.has_permission('products.pricing.manage') then
        raise exception 'FORBIDDEN_PRICING' using errcode='42501';
      end if;
      if current_variant.stock is distinct from greatest((variant->>'stock')::int, 0)
        and not public.has_permission('inventory.manage') then
        raise exception 'FORBIDDEN_INVENTORY' using errcode='42501';
      end if;
      update public.product_variants set
        name = coalesce(nullif(btrim(variant->>'name'), ''), 'Cấu hình mặc định'),
        sku = upper(btrim(variant->>'sku')), mpn = nullif(btrim(variant->>'mpn'), ''),
        price = greatest((variant->>'price')::numeric, 0),
        compare_at_price = nullif(variant->>'compare_at_price','')::numeric,
        stock = greatest((variant->>'stock')::int, 0),
        is_default = coalesce((variant->>'is_default')::boolean, false),
        is_active = coalesce((variant->>'is_active')::boolean, true),
        min_order_qty = greatest(coalesce((variant->>'min_order_qty')::int, 1), 1),
        quantity_step = greatest(coalesce((variant->>'quantity_step')::int, 1), 1),
        low_stock_threshold = greatest(coalesce((variant->>'low_stock_threshold')::int, 5), 0),
        attributes = coalesce(variant->'attributes','{}'::jsonb), specs = coalesce(variant->'specs','{}'::jsonb),
        catalog_content = coalesce(variant->'catalog_content','{}'::jsonb)
      where id=saved_variant_id
        and (not (variant ? 'expected_stock') or stock = (variant->>'expected_stock')::int);
      if not found then raise exception 'INVENTORY_CONFLICT' using errcode='40001'; end if;
    else
      if (greatest((variant->>'price')::numeric, 0) <> 0 and not public.has_permission('products.pricing.manage'))
        or (greatest(coalesce((variant->>'stock')::int,0),0) <> 0 and not public.has_permission('inventory.manage')) then
        raise exception 'FORBIDDEN_VARIANT_VALUE' using errcode='42501';
      end if;
      insert into public.product_variants(product_id,name,sku,mpn,price,compare_at_price,stock,is_default,
        is_active,min_order_qty,quantity_step,low_stock_threshold,attributes,specs,catalog_content)
      values (pid, coalesce(nullif(btrim(variant->>'name'), ''), 'Cấu hình mặc định'), upper(btrim(variant->>'sku')),
        nullif(btrim(variant->>'mpn'), ''), greatest((variant->>'price')::numeric,0),
        nullif(variant->>'compare_at_price','')::numeric, greatest(coalesce((variant->>'stock')::int,0),0),
        coalesce((variant->>'is_default')::boolean,false), coalesce((variant->>'is_active')::boolean,true),
        greatest(coalesce((variant->>'min_order_qty')::int,1),1), greatest(coalesce((variant->>'quantity_step')::int,1),1),
        greatest(coalesce((variant->>'low_stock_threshold')::int,5),0), coalesce(variant->'attributes','{}'::jsonb),
        coalesce(variant->'specs','{}'::jsonb), coalesce(variant->'catalog_content','{}'::jsonb))
      returning id into saved_variant_id;
    end if;
    saved_variant_ids := array_append(saved_variant_ids, saved_variant_id);
    if (jsonb_array_length(coalesce(variant->'tiers','[]'::jsonb)) > 0
      or exists (select 1 from public.price_tiers where price_tiers.variant_id=saved_variant_id))
      and not public.has_permission('products.pricing.manage') then
      raise exception 'FORBIDDEN_PRICING' using errcode='42501';
    end if;
    delete from public.price_tiers where price_tiers.variant_id=saved_variant_id;
    insert into public.price_tiers(variant_id,min_qty,price)
      select saved_variant_id, greatest((tier->>'min_qty')::int, 2), greatest((tier->>'price')::numeric, 0)
      from jsonb_array_elements(coalesce(variant->'tiers','[]'::jsonb)) tier;
  end loop;
  -- Variants removed from the editor remain in history but stop being sellable.
  update public.product_variants set is_active = false
    where product_id = pid
      and not (id = any(saved_variant_ids));
  update public.product_variants set is_default = false
    where product_id=pid and is_default and not is_active;
  perform public.recompute_product_stats(pid);
  insert into public.admin_audit_logs(actor_id, action, entity_type, entity_id, before_data, after_data)
    values (auth.uid(), case when p_product_id is null then 'product.created' else 'product.updated' end,
      'product', pid, old_product,
      (select jsonb_build_object('id',id,'name',name,'sku',sku,'slug',slug,'status',status,
        'category_id',category_id,'brand_id',brand_id) from public.products where id=pid));
  return pid;
exception when unique_violation then
  raise exception 'PRODUCT_OR_VARIANT_SKU_OR_SLUG_EXISTS' using errcode='23505';
end;
$$;

commit;
