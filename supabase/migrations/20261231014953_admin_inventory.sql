create function private.admin_update_inventory(p_changes jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  change jsonb;
  variant_id uuid;
  expected integer;
  quantity integer;
  changed integer := 0;
begin
  if actor is null or not public.has_permission('admin.access')
    or not public.has_permission('inventory.manage') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'INVALID_INVENTORY_CHANGES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) not between 1 and 5000
    or (select count(distinct (item->>'id')::uuid) from jsonb_array_elements(p_changes) as item)
      <> jsonb_array_length(p_changes) then
    raise exception 'INVALID_INVENTORY_CHANGES' using errcode = '22023';
  end if;

  perform private.acquire_catalog_lock();
  for change in select item from jsonb_array_elements(p_changes) as item loop
    if jsonb_typeof(change->'expected_stock') is distinct from 'number'
      or jsonb_typeof(change->'stock') is distinct from 'number' then
      raise exception 'INVALID_INVENTORY_QUANTITY' using errcode = '22023';
    end if;
    variant_id := (change->>'id')::uuid;
    expected := (change->>'expected_stock')::integer;
    quantity := (change->>'stock')::integer;
    if expected < 0 or quantity < 0 or expected = quantity then
      raise exception 'INVALID_INVENTORY_QUANTITY' using errcode = '22023';
    end if;

    update public.product_variants set stock = quantity
    where id = variant_id and stock = expected;
    if not found then
      raise exception 'INVENTORY_CONFLICT' using errcode = '40001';
    end if;

    insert into public.admin_audit_logs(actor_id, action, entity_type, entity_id, before_data, after_data)
    values (actor, 'inventory.adjusted', 'product_variant', variant_id,
      jsonb_build_object('stock', expected), jsonb_build_object('stock', quantity));
    changed := changed + 1;
  end loop;
  return changed;
end;
$$;

revoke all on function private.admin_update_inventory(jsonb) from public, anon, authenticated, service_role;
grant execute on function private.admin_update_inventory(jsonb) to authenticated;

create function public.admin_update_inventory(p_changes jsonb) returns integer
language sql security invoker set search_path = '' as $$
  select private.admin_update_inventory(p_changes);
$$;

revoke all on function public.admin_update_inventory(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.admin_update_inventory(jsonb) to authenticated;
