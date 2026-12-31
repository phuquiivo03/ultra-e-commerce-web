begin;

insert into public.permissions(name, description)
values ('orders.create_store', 'Tạo đơn tại cửa hàng và ghi nhận đã thanh toán')
on conflict (name) do nothing;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.name in ('admin', 'order_manager') and p.name = 'orders.create_store'
on conflict do nothing;

-- This method is available to staff orders only.
insert into public.shipping_methods(code, name, fee, is_active, is_test)
values ('staff_store_pickup', 'Nhận hàng tại cửa hàng', 0, false, false);

alter table public.order_payment_confirmations
  drop constraint order_payment_confirmations_payment_method_check,
  add constraint order_payment_confirmations_payment_method_check
    check (payment_method in ('bank_transfer', 'cod', 'store')),
  drop constraint payment_receiving_scope_valid,
  add constraint payment_receiving_scope_valid check (
    (payment_method = 'bank_transfer' and transaction_reference is not null
      and length(transaction_reference) between 1 and 160
      and (receiving_account_scope = 'store_bank_transfer' or receiving_account_scope ~ '^[0-9]{6}:[0-9]{6,19}$'))
    or (payment_method in ('cod', 'store') and transaction_reference is null and receiving_account_scope is null)
  );

create function private.admin_store_order_catalog(p_search text, p_variant_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform private.require_order_permission('orders.create_store');
  if p_search is null or length(p_search) > 120 or coalesce(cardinality(p_variant_ids), 0) > 50 then
    raise exception 'INVALID_STORE_SEARCH';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', product.id, 'name', product.name, 'variants', variants.data
  ) order by product.name, product.id), '[]'::jsonb)
  into result
  from (
    select p.id, p.name from public.products p
    where p.status = 'active' and p.data_verified and public.category_is_visible(p.category_id)
      and exists (
        select from public.product_variants v
        where v.product_id = p.id and v.is_active
          and (case when p_variant_ids is not null then v.id = any(p_variant_ids)
            else strpos(lower(concat_ws(' ', p.name, p.mpn, v.name, v.mpn)), lower(btrim(p_search))) > 0 end)
      )
    order by p.name, p.id
    limit (case when p_variant_ids is null then 20 else 50 end)
  ) product
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', v.id, 'name', v.name, 'stock', v.stock, 'min', v.min_order_qty,
      'step', v.quantity_step,
      'price', round(v.price * (100 - p.discount_percent) / 100),
      'tiers', coalesce((
        select jsonb_agg(jsonb_build_object('min', t.min_qty,
          'price', round(t.price * (100 - p.discount_percent) / 100)) order by t.min_qty desc)
        from public.price_tiers t where t.variant_id = v.id
      ), '[]'::jsonb)
    ) order by v.is_default desc, v.name, v.id) as data
    from public.product_variants v join public.products p on p.id = v.product_id
    where v.product_id = product.id and v.is_active
      and (p_variant_ids is null or v.id = any(p_variant_ids))
  ) variants;
  return result;
end $$;

create function private.admin_create_store_order(p_request jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  customer_name text := btrim(p_request->>'name');
  customer_phone text := btrim(p_request->>'phone');
  customer_email text := nullif(btrim(p_request->>'email'), '');
  request_id uuid;
  request_digest text;
  request_scope text;
  existing private.checkout_requests;
  items jsonb;
  lines jsonb;
  line record;
  total_amount numeric;
  order_id uuid := gen_random_uuid();
  pickup_id uuid;
  actor_id uuid := auth.uid();
  actor_name text;
  sold_at timestamptz;
begin
  perform private.require_order_permission('orders.create_store');
  if jsonb_typeof(p_request) is distinct from 'object'
    or jsonb_typeof(p_request->'name') is distinct from 'string'
    or jsonb_typeof(p_request->'phone') is distinct from 'string'
    or (p_request ? 'email' and jsonb_typeof(p_request->'email') is distinct from 'string')
    or coalesce(length(customer_name), 0) not between 2 and 120
    or coalesce(customer_phone, '') !~ '^(0[0-9]{9}|\+84[0-9]{9})$'
    or (customer_email is not null and (
      length(customer_email) > 254 or customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    )) then raise exception 'INVALID_RECIPIENT'; end if;
  if coalesce(p_request->>'idempotencyKey', '') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    or jsonb_typeof(p_request->'expectedTotal') is distinct from 'number'
    or (p_request->>'expectedTotal')::numeric not between 0 and 999999999999
    or (p_request->>'expectedTotal')::numeric <> trunc((p_request->>'expectedTotal')::numeric)
    then raise exception 'INVALID_STORE_REQUEST'; end if;

  request_id := (p_request->>'idempotencyKey')::uuid;
  items := private.checkout_normalize_items(p_request->'items');
  request_scope := 'store:' || actor_id::text;
  request_digest := encode(sha256(convert_to(jsonb_build_array(
    customer_name, customer_phone, customer_email, items, p_request->'expectedTotal'
  )::text, 'UTF8')), 'hex');

  -- Shares the catalog lock with checkout and inventory edits.
  perform private.acquire_catalog_lock();
  select * into existing from private.checkout_requests
    where scope = request_scope and idempotency_key = request_id;
  if found then
    if existing.request_hash <> request_digest then raise exception 'IDEMPOTENCY_PAYLOAD_CHANGED'; end if;
    return existing.order_id;
  end if;

  select private.checkout_total(sum(l.unit_price * l.quantity), 0, 0), jsonb_agg(to_jsonb(l) order by l.variant_id)
    into total_amount, lines from private.checkout_price_lines(items, false) l;
  if total_amount <> (p_request->>'expectedTotal')::numeric then raise exception 'PRICE_CHANGED'; end if;

  select id into strict pickup_id from public.shipping_methods where code = 'staff_store_pickup';
  sold_at := clock_timestamp();
  actor_name := private.order_actor_name();

  insert into public.orders(id, lookup_code, customer_name, phone, email, address, payment_method,
    payment_status, status, subtotal, total, inventory_status, shipping_method_id, delivered_at, created_at, updated_at)
  values (order_id, 'MM-' || upper(encode(extensions.gen_random_bytes(16), 'hex')), customer_name, customer_phone,
    customer_email, 'Nhận hàng tại cửa hàng', 'store', 'paid', 'delivered', total_amount, total_amount,
    'deducted', pickup_id, sold_at, sold_at, sold_at);

  for line in select * from jsonb_to_recordset(lines) as x(variant_id uuid, product_id uuid,
    product_name text, variant_name text, quantity int, unit_price numeric) order by variant_id loop
    insert into public.order_items(order_id, product_id, variant_id, product_name, variant_name, price, quantity)
    values (order_id, line.product_id, line.variant_id, line.product_name, line.variant_name, line.unit_price, line.quantity);
    update public.product_variants set stock = stock - line.quantity where id = line.variant_id;
  end loop;

  insert into public.order_shipments(order_id, delivery_kind, carrier_name, handed_over_at, delivered_at, created_by, updated_by)
  values (order_id, 'pickup', 'Nhận hàng tại cửa hàng', sold_at, sold_at, actor_id, actor_id);

  insert into public.order_payment_confirmations(order_id, payment_method, amount, confirmed_by, actor_name_snapshot, confirmed_at)
  values (order_id, 'store', total_amount, actor_id, actor_name, sold_at);

  insert into public.order_activity_logs(order_id, event_type, actor_type, actor_id, actor_name_snapshot, metadata)
  values (order_id, 'payment_confirmed', 'staff', actor_id, actor_name,
    jsonb_build_object('amount', total_amount, 'paymentMethod', 'store'));

  insert into private.checkout_requests(scope, idempotency_key, request_hash, order_id)
  values (request_scope, request_id, request_digest, order_id);
  return order_id;
end $$;

create or replace function private.order_created_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.payment_method = 'store' and auth.uid() is not null then
    insert into public.order_activity_logs(order_id, event_type, actor_type, actor_id, actor_name_snapshot, new_status, created_at)
    values (new.id, 'created', 'staff', auth.uid(), private.order_actor_name(), new.status, new.created_at);
  else
    insert into public.order_activity_logs(order_id, event_type, actor_type, actor_id, actor_name_snapshot, new_status, created_at)
    values (new.id, 'created', case when new.user_id is null then 'guest' else 'customer' end,
      new.user_id, 'Khách hàng', new.status, new.created_at);
  end if;
  return new;
end $$;

create function public.admin_store_order_catalog(p_search text, p_variant_ids uuid[] default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.admin_store_order_catalog(p_search, p_variant_ids);
$$;

create function public.admin_create_store_order(p_request jsonb)
returns uuid language sql security invoker set search_path = '' as $$
  select private.admin_create_store_order(p_request);
$$;

revoke all on function private.admin_store_order_catalog(text, uuid[]), private.admin_create_store_order(jsonb),
  public.admin_store_order_catalog(text, uuid[]), public.admin_create_store_order(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.admin_store_order_catalog(text, uuid[]), private.admin_create_store_order(jsonb),
  public.admin_store_order_catalog(text, uuid[]), public.admin_create_store_order(jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
