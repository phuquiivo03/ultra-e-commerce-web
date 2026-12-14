begin;

-- Legacy coupons were never enabled in live checkout. Keep their data and reserve
-- their codes without publishing them as part of this migration.
alter table public.coupons
  add column visibility text,
  add column version bigint not null default 0,
  add constraint checkout_coupon_configuration check (
    visibility is null or (
      visibility in ('public', 'assigned') and code ~ '^[A-Z0-9][A-Z0-9_-]{0,29}$'
      and expires_at is not null and discount_type in ('percent', 'fixed') and value > 0
    )
  );
create index coupons_normalized_legacy_idx on public.coupons (upper(btrim(code))) where visibility is null;
alter table public.orders add column coupon_code text;
alter table public.orders add constraint order_voucher_amount_valid check (coupon_code is null or discount <= subtotal);

create table private.voucher_assignments (
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (coupon_id, user_id)
);
create table private.voucher_redemptions (
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid not null unique references public.orders(id),
  primary key (coupon_id, user_id)
);
alter table private.voucher_assignments enable row level security;
alter table private.voucher_redemptions enable row level security;
revoke all on private.voucher_assignments, private.voucher_redemptions from public, anon, authenticated, service_role;

insert into public.permissions(name, description)
values ('vouchers.manage', 'Quản lý và cấp voucher') on conflict do nothing;
insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.name = 'admin' and p.name = 'vouchers.manage' on conflict do nothing;

alter table public.admin_audit_logs drop constraint admin_audit_logs_entity_type_check,
  add constraint admin_audit_logs_entity_type_check
    check (entity_type in ('product','variant','category','brand','spec_definition','voucher'));

create function private.checkout_normalize_items(p_items jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare normalized jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID_ITEMS'; end if;
  if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'INVALID_ITEMS'; end if;
  if exists (
    select from jsonb_array_elements(p_items) i
    where jsonb_typeof(i) <> 'object'
      or case when jsonb_typeof(i->'quantity') = 'number' then
        (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)
        or (i->>'quantity')::numeric not between 1 and 10000
      else true end
      or jsonb_typeof(i->'variantId') is distinct from 'string'
      or coalesce(i->>'variantId','') !~ '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$'
  ) then raise exception 'INVALID_LINE'; end if;
  select jsonb_agg(jsonb_build_object('variantId',variant_id,'quantity',quantity) order by variant_id)
  into normalized from (
    select (i->>'variantId')::uuid variant_id, sum((i->>'quantity')::int) quantity
    from jsonb_array_elements(p_items) i group by 1
  ) lines;
  if exists (select from jsonb_array_elements(normalized) i where (i->>'quantity')::int > 10000)
    then raise exception 'QUANTITY_LIMIT'; end if;
  return normalized;
end $$;

create function private.checkout_price_lines(p_items jsonb, p_allow_test boolean)
returns table(variant_id uuid, product_id uuid, product_name text, variant_name text, sku text, quantity int, unit_price numeric)
language plpgsql stable set search_path = '' as $$
declare line record; v public.product_variants; p public.products;
begin
  for line in select (i->>'variantId')::uuid id, (i->>'quantity')::int qty from jsonb_array_elements(p_items) i order by 1 loop
    select * into v from public.product_variants where id = line.id;
    if not found or not v.is_active then raise exception 'VARIANT_UNAVAILABLE'; end if;
    select * into p from public.products where id = v.product_id;
    if p.status <> 'active' or not public.category_is_visible(p.category_id)
      or (not p.data_verified and not coalesce(p_allow_test,false)) then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    perform private.validate_product(p.id);
    if line.qty < v.min_order_qty or (line.qty-v.min_order_qty)%v.quantity_step <> 0 then raise exception 'QUANTITY_RULE'; end if;
    if v.stock < line.qty then raise exception 'INSUFFICIENT_STOCK'; end if;
    return query select v.id,p.id,p.name,v.name,v.sku,line.qty,
      round(coalesce((select t.price from public.price_tiers t where t.variant_id=v.id and t.min_qty<=line.qty
        order by t.min_qty desc limit 1),v.price) * (100-p.discount_percent)/100);
  end loop;
end $$;

create function private.checkout_coupon_code(p_request jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare code text;
begin
  if p_request ? 'coupon' and jsonb_typeof(p_request->'coupon') is distinct from 'string' then raise exception 'INVALID_VOUCHER'; end if;
  code := nullif(upper(btrim(p_request->>'coupon', E' \t\n\r')), '');
  if code !~ '^[A-Z0-9][A-Z0-9_-]{0,29}$' then raise exception 'INVALID_VOUCHER'; end if;
  return code;
end $$;

create function private.checkout_shipping_fee(p_shipping uuid, p_city text, p_allow_test boolean, p_lock boolean)
returns numeric language plpgsql set search_path = '' as $$
declare shipping public.shipping_methods;
begin
  if p_lock then
    select * into shipping from public.shipping_methods where id=p_shipping for share;
  else
    select * into shipping from public.shipping_methods where id=p_shipping;
  end if;
  if not found or not shipping.is_active or (shipping.is_test and not coalesce(p_allow_test,false))
    or not coalesce(p_city=any(shipping.regions),false) then raise exception 'SHIPPING_UNAVAILABLE'; end if;
  return shipping.fee;
end $$;

create function private.checkout_voucher(p_code text, p_user uuid, p_subtotal numeric, p_lock boolean)
returns table(coupon_id uuid, discount numeric) language plpgsql set search_path = '' as $$
declare voucher public.coupons;
begin
  if p_code is null then return query select null::uuid,0::numeric; return; end if;
  if p_user is null then raise exception 'VOUCHER_LOGIN_REQUIRED'; end if;
  if p_lock then
    select * into voucher from public.coupons where code=p_code and visibility is not null for share;
  else
    select * into voucher from public.coupons where code=p_code and visibility is not null;
  end if;
  if not found or (voucher.visibility = 'assigned' and not exists (
    select from private.voucher_assignments a where a.coupon_id=voucher.id and a.user_id=p_user
  )) then raise exception 'INVALID_VOUCHER'; end if;
  if not voucher.is_active then raise exception 'INVALID_VOUCHER'; end if;
  if voucher.expires_at <= clock_timestamp() then raise exception 'VOUCHER_EXPIRED'; end if;
  if exists (select from private.voucher_redemptions r where r.coupon_id=voucher.id and r.user_id=p_user)
    then raise exception 'VOUCHER_USED'; end if;
  if p_subtotal < voucher.min_order then raise exception 'VOUCHER_MINIMUM'; end if;
  return query select voucher.id, least(p_subtotal,
    case voucher.discount_type when 'percent' then floor(p_subtotal*voucher.value/100) else voucher.value end);
end $$;

create function private.checkout_total(p_subtotal numeric, p_shipping numeric, p_discount numeric)
returns numeric language plpgsql immutable set search_path = '' as $$
declare total numeric := p_subtotal+p_shipping-p_discount;
begin
  if p_subtotal>999999999999 or total>999999999999 then raise exception 'TOTAL_LIMIT'; end if;
  return total;
end $$;

create function public.quote_checkout(p_request jsonb, p_actor_user uuid default null, p_allow_test boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare subtotal numeric; fee numeric := 0; discount numeric; code text; shipping_text text;
begin
  if jsonb_typeof(p_request) is distinct from 'object' then raise exception 'INVALID_REQUEST_FIELDS'; end if;
  code := private.checkout_coupon_code(p_request);
  if code is not null and p_actor_user is null then raise exception 'VOUCHER_LOGIN_REQUIRED'; end if;
  if p_request ? 'shippingMethodId' then
    shipping_text := p_request->>'shippingMethodId';
    if jsonb_typeof(p_request->'shippingMethodId') is distinct from 'string'
      or shipping_text !~ '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$'
      or jsonb_typeof(p_request->'city') is distinct from 'string' then raise exception 'SHIPPING_UNAVAILABLE'; end if;
    fee := private.checkout_shipping_fee(shipping_text::uuid,p_request->>'city',p_allow_test,false);
  end if;
  select sum(l.unit_price*l.quantity) into subtotal
    from private.checkout_price_lines(private.checkout_normalize_items(p_request->'items'),p_allow_test) l;
  select v.discount into discount from private.checkout_voucher(code,p_actor_user,subtotal,false) v;
  return jsonb_build_object('subtotal',subtotal,'shippingFee',fee,'discount',discount,'couponCode',code,
    'total',private.checkout_total(subtotal,fee,discount));
end $$;

create or replace function private.create_order_before_vietqr(
  p_request jsonb, p_actor_user uuid, p_guest_session_hash text, p_guest_proof_hash text, p_allow_test boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  normalized jsonb; contract jsonb; request_digest text; scope_key text; existing private.checkout_requests;
  order_uuid uuid := gen_random_uuid(); order_code text; subtotal_amount numeric; total_amount numeric;
  fee numeric; voucher_discount numeric; voucher_code text; voucher_id uuid; lines jsonb; line record;
  k uuid; address_value text; shipping_id uuid;
begin
  if jsonb_typeof(p_request) is distinct from 'object'
    or exists(select from (values ('idempotencyKey'),('shippingMethodId'),('paymentMethod'),('name'),('phone'),('city'),('ward'),('address')) required(key)
      where jsonb_typeof(p_request->required.key) is distinct from 'string')
    or exists(select from (values ('email'),('note')) optional(key)
      where p_request ? optional.key and jsonb_typeof(p_request->optional.key) <> 'string')
    or (p_request ? 'invoice' and jsonb_typeof(p_request->'invoice') <> 'boolean')
    then raise exception 'INVALID_REQUEST_FIELDS'; end if;
  if p_actor_user is null and (p_guest_session_hash !~ '^[a-f0-9]{64}$' or p_guest_proof_hash !~ '^[a-f0-9]{64}$'
    or p_guest_session_hash is null or p_guest_proof_hash is null) then raise exception 'GUEST_CONTEXT_REQUIRED'; end if;
  k := (p_request->>'idempotencyKey')::uuid;
  if k is null then raise exception 'IDEMPOTENCY_KEY_REQUIRED'; end if;
  normalized := private.checkout_normalize_items(p_request->'items');
  if p_request->>'paymentMethod' not in ('cod','bank_transfer') then raise exception 'PAYMENT_METHOD_UNSUPPORTED'; end if;
  if coalesce((p_request->>'invoice')::boolean,false) then raise exception 'FEATURE_NOT_ENABLED'; end if;
  voucher_code := private.checkout_coupon_code(p_request);
  if voucher_code is not null and p_actor_user is null then raise exception 'VOUCHER_LOGIN_REQUIRED'; end if;
  if length(trim(coalesce(p_request->>'name',''))) not between 2 and 120
    or coalesce(p_request->>'phone','') !~ '^(0[0-9]{9}|\+84[0-9]{9})$'
    or length(trim(coalesce(p_request->>'address',''))) not between 5 and 500
    or length(coalesce(p_request->>'note',''))>500 or length(coalesce(p_request->>'email',''))>254
    or length(coalesce(p_request->>'ward','')) not between 2 and 120
    or length(coalesce(p_request->>'city','')) not between 1 and 100 then raise exception 'INVALID_RECIPIENT'; end if;
  if jsonb_typeof(p_request->'expectedTotal') is distinct from 'number'
    or (p_request->>'expectedTotal')::numeric <> trunc((p_request->>'expectedTotal')::numeric)
    or (p_request->>'expectedTotal')::numeric not between 0 and 999999999999 then raise exception 'INVALID_EXPECTED_TOTAL'; end if;
  scope_key := case when p_actor_user is not null then 'user:'||p_actor_user::text else 'guest:'||p_guest_session_hash end;
  contract := jsonb_build_object('items',normalized,'name',trim(p_request->>'name'),
    'phone',p_request->>'phone','email',coalesce(p_request->>'email',''),'address',trim(p_request->>'address'),
    'city',p_request->>'city','ward',p_request->>'ward','note',coalesce(p_request->>'note',''),
    'shippingMethodId',p_request->>'shippingMethodId','paymentMethod',p_request->>'paymentMethod',
    'expectedTotal',p_request->'expectedTotal');
  -- Requests without a voucher keep the pre-migration digest.
  if voucher_code is not null then contract := contract||jsonb_build_object('coupon',voucher_code); end if;
  request_digest := encode(sha256(convert_to(contract::text,'UTF8')),'hex');
  perform private.acquire_catalog_lock();
  select * into existing from private.checkout_requests where scope=scope_key and idempotency_key=k;
  if found then
    if existing.request_hash<>request_digest then raise exception 'IDEMPOTENCY_PAYLOAD_CHANGED'; end if;
    return private.order_result(existing.order_id);
  end if;
  shipping_id := (p_request->>'shippingMethodId')::uuid;
  fee := private.checkout_shipping_fee(shipping_id,p_request->>'city',p_allow_test,true);
  perform p.id from public.products p where p.id in (
    select v.product_id from public.product_variants v join jsonb_array_elements(normalized) i on v.id=(i->>'variantId')::uuid
  ) order by p.id for update;
  perform v.id from public.product_variants v join jsonb_array_elements(normalized) i on v.id=(i->>'variantId')::uuid
    order by v.id for update of v;
  select sum(l.unit_price*l.quantity),jsonb_agg(to_jsonb(l) order by l.variant_id)
    into subtotal_amount,lines from private.checkout_price_lines(normalized,p_allow_test) l;
  select v.coupon_id,v.discount into voucher_id,voucher_discount
    from private.checkout_voucher(voucher_code,p_actor_user,subtotal_amount,true) v;
  total_amount := private.checkout_total(subtotal_amount,fee,voucher_discount);
  if total_amount<>(p_request->>'expectedTotal')::numeric then raise exception 'PRICE_CHANGED'; end if;
  if total_amount=0 and p_request->>'paymentMethod'='bank_transfer' then raise exception 'VOUCHER_ZERO_TRANSFER'; end if;
  order_code := 'MM-'||upper(encode(extensions.gen_random_bytes(16),'hex'));
  address_value := trim(p_request->>'address')||', '||(p_request->>'ward')||', '||(p_request->>'city');
  insert into public.orders(id,lookup_code,user_id,customer_name,phone,email,address,payment_method,subtotal,
    shipping_fee,discount,coupon_code,total,note,idempotency_key,request_hash,inventory_status,shipping_method_id,guest_session_hash,guest_proof_hash)
  values(order_uuid,order_code,p_actor_user,trim(p_request->>'name'),p_request->>'phone',nullif(p_request->>'email',''),address_value,
    p_request->>'paymentMethod',subtotal_amount,fee,voucher_discount,voucher_code,total_amount,nullif(p_request->>'note',''),k,
    request_digest,'deducted',shipping_id,case when p_actor_user is null then p_guest_session_hash end,
    case when p_actor_user is null then p_guest_proof_hash end);
  if voucher_id is not null then
    insert into private.voucher_redemptions(coupon_id,user_id,order_id) values(voucher_id,p_actor_user,order_uuid)
    on conflict (coupon_id,user_id) do nothing;
    if not found then raise exception 'VOUCHER_USED'; end if;
  end if;
  for line in select * from jsonb_to_recordset(lines) as x(variant_id uuid, product_id uuid, product_name text, variant_name text,
      sku text, quantity int, unit_price numeric) order by variant_id loop
    insert into public.order_items(order_id,product_id,variant_id,product_name,variant_name,sku_snapshot,price,quantity)
    values(order_uuid,line.product_id,line.variant_id,line.product_name,line.variant_name,line.sku,line.unit_price,line.quantity);
    update public.product_variants set stock=stock-line.quantity where id=line.variant_id;
  end loop;
  insert into private.checkout_requests(scope,idempotency_key,request_hash,order_id) values(scope_key,k,request_digest,order_uuid);
  return private.order_result(order_uuid);
end $$;

create or replace function private.order_result(p_order uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',o.id,'code',o.lookup_code,'createdAt',o.created_at,'status',o.status,
    'paymentMethod',o.payment_method,'paymentStatus',o.payment_status,'subtotal',o.subtotal,'shippingFee',o.shipping_fee,
    'discount',o.discount,'couponCode',o.coupon_code,'total',o.total,'shippingName',s.name,'estimate',s.estimate,
    'items',coalesce((select jsonb_agg(jsonb_build_object('productId',i.product_id,'variantId',i.variant_id,
      'name',i.product_name,'variant',i.variant_name,'sku',i.sku_snapshot,'quantity',i.quantity,
      'unitPrice',i.price,'subtotal',i.price*i.quantity) order by i.id) from public.order_items i where i.order_id=o.id),'[]'))
  from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id where o.id=p_order;
$$;

create or replace function private.admin_order_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$ begin
  perform private.require_order_permission('orders.read');
  return private.admin_order_detail_before_vietqr(p_id)||
    (select jsonb_build_object('payment_reference',payment_reference,'payment_reported_at',payment_reported_at,
      'payment_bank_snapshot',payment_bank_snapshot,'coupon_code',coupon_code) from public.orders where id=p_id);
end $$;

create function public.list_checkout_vouchers(p_actor_user uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code',c.code,'discountType',c.discount_type,'value',c.value,
    'minimum',c.min_order,'expiresAt',c.expires_at,'visibility',c.visibility,'used',r.user_id is not null)
    order by c.expires_at,c.code),'[]')
  from public.coupons c
  left join private.voucher_redemptions r on r.coupon_id=c.id and r.user_id=p_actor_user
  where c.is_active and c.expires_at>statement_timestamp() and (c.visibility='public' or (
    c.visibility='assigned' and exists(select from private.voucher_assignments a where a.coupon_id=c.id and a.user_id=p_actor_user)
  ));
$$;

create function private.manage_vouchers(p_action text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  current_voucher public.coupons; saved_voucher public.coupons; target_user uuid;
  target_email text; result jsonb; voucher_id uuid; code_value text;
  scope_value text; kind text; search text; filter text; expiry timestamptz;
  benefit numeric; minimum numeric; enabled boolean; page_offset int := 0;
begin
  if auth.uid() is null or not public.has_permission('admin.access') or not public.has_permission('vouchers.manage')
    then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or p_action is null
    or p_action not in ('list','assignments','lookup','save','grant','revoke')
    then raise exception 'INVALID_VOUCHER_INPUT'; end if;
  if p_action in ('list','assignments') then
    page_offset := coalesce((p_data->>'offset')::int,0);
    if page_offset<0 or page_offset>100000 then raise exception 'INVALID_VOUCHER_INPUT'; end if;
  end if;
  if p_action='list' then
    search := upper(btrim(coalesce(p_data->>'search','')));
    filter := coalesce(p_data->>'status','');
    scope_value := coalesce(p_data->>'visibility','');
    if length(search)>30 or filter not in ('','active','inactive','expired')
      or scope_value not in ('','public','assigned') then raise exception 'INVALID_VOUCHER_INPUT'; end if;
    select coalesce(jsonb_agg(to_jsonb(rows) order by rows.created_at desc,rows.id desc),'[]') into result from (
      select c.*, case when c.expires_at<=statement_timestamp() then 'expired' when c.is_active then 'active' else 'inactive' end status
      from public.coupons c where c.visibility is not null and (scope_value='' or c.visibility=scope_value)
        and position(search in c.code)>0
        and (filter='' or filter=case when c.expires_at<=statement_timestamp() then 'expired' when c.is_active then 'active' else 'inactive' end)
      order by c.created_at desc,c.id desc limit 21 offset page_offset
    ) rows;
    return result;
  end if;
  if p_action='lookup' then
    target_email := lower(btrim(p_data->>'email'));
    if target_email is null or length(target_email)>254 or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
      then raise exception 'INVALID_VOUCHER_INPUT'; end if;
    select coalesce(jsonb_agg(to_jsonb(matches)),'[]') into result from (
      select u.id "userId",u.email,p.full_name name
      from auth.users u left join public.profiles p on p.id=u.id where lower(u.email)=target_email
        and (to_jsonb(u)->>'deleted_at') is null limit 2
    ) matches;
    if jsonb_array_length(result)<>1 then raise exception 'VOUCHER_ACCOUNT_UNAVAILABLE'; end if;
    return result->0;
  end if;
  voucher_id := (p_data->>'id')::uuid;
  if p_action='assignments' then
    if not exists(select from public.coupons where id=voucher_id and visibility='assigned')
      then raise exception 'INVALID_VOUCHER_INPUT'; end if;
    select coalesce(jsonb_agg(to_jsonb(rows) order by rows."userId"),'[]') into result from (
      select u.id "userId",u.email,p.full_name name,(r.user_id is not null) used
      from private.voucher_assignments a join auth.users u on u.id=a.user_id
      left join public.profiles p on p.id=u.id
      left join private.voucher_redemptions r on r.coupon_id=a.coupon_id and r.user_id=a.user_id
      where a.coupon_id=voucher_id order by u.id limit 21 offset page_offset
    ) rows;
    return result;
  end if;
  if voucher_id is not null then
    -- This lock also serializes eligibility edits with checkout's voucher read.
    select * into current_voucher from public.coupons where id=voucher_id and visibility is not null for update;
    if not found then raise exception 'INVALID_VOUCHER_INPUT'; end if;
  end if;
  if p_action='save' then
    if jsonb_typeof(p_data->'value') is distinct from 'number'
      or jsonb_typeof(p_data->'minOrder') is distinct from 'number'
      or jsonb_typeof(p_data->'active') is distinct from 'boolean'
      or jsonb_typeof(p_data->'expiresAt') is distinct from 'string'
      or (p_data->>'expiresAt') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?(Z|\+07:00)$'
      then raise exception 'INVALID_VOUCHER_INPUT'; end if;
    kind := p_data->>'discountType';
    benefit := (p_data->>'value')::numeric;
    minimum := (p_data->>'minOrder')::numeric;
    enabled := (p_data->>'active')::boolean;
    expiry := (p_data->>'expiresAt')::timestamptz;
    if kind is null or kind not in ('percent','fixed') or benefit<>trunc(benefit)
      or benefit not between 1 and 999999999999 or (kind='percent' and benefit>100)
      or minimum<>trunc(minimum) or minimum not between 0 and 999999999999
      then raise exception 'INVALID_VOUCHER_INPUT'; end if;
    if voucher_id is null then
      code_value := private.checkout_coupon_code(jsonb_build_object('coupon',p_data->>'code'));
      scope_value := p_data->>'visibility';
      if code_value is null or scope_value is null or scope_value not in ('public','assigned')
        then raise exception 'INVALID_VOUCHER_INPUT'; end if;
      if exists(select from public.coupons where visibility is null and upper(btrim(code))=code_value)
        then raise exception 'VOUCHER_CODE_EXISTS'; end if;
      insert into public.coupons(code,visibility,discount_type,value,min_order,is_active,expires_at)
      values(code_value,scope_value,kind,benefit,minimum,enabled,expiry)
      on conflict(code) do nothing returning * into saved_voucher;
      if not found then raise exception 'VOUCHER_CODE_EXISTS'; end if;
    else
      if current_voucher.version is distinct from (p_data->>'version')::bigint then raise exception 'VOUCHER_EDIT_CONFLICT'; end if;
      update public.coupons set discount_type=kind,value=benefit,min_order=minimum,is_active=enabled,expires_at=expiry,
        version=version+1 where id=voucher_id returning * into saved_voucher;
    end if;
    insert into public.admin_audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data)
    values(auth.uid(),case when voucher_id is null then 'voucher.created' else 'voucher.updated' end,
      'voucher',saved_voucher.id,case when voucher_id is not null then to_jsonb(current_voucher) end,to_jsonb(saved_voucher));
    return to_jsonb(saved_voucher);
  end if;
  if p_action not in ('grant','revoke') or current_voucher.visibility is distinct from 'assigned'
    then raise exception 'INVALID_VOUCHER_INPUT'; end if;
  target_user := (p_data->>'userId')::uuid;
  if p_action='grant' then
    if target_user is null or not exists(select from auth.users u where u.id=target_user and (to_jsonb(u)->>'deleted_at') is null)
      then raise exception 'VOUCHER_ACCOUNT_UNAVAILABLE'; end if;
    insert into private.voucher_assignments values(voucher_id,target_user) on conflict do nothing;
  else
    delete from private.voucher_assignments where coupon_id=voucher_id and user_id=target_user;
  end if;
  if found then
    insert into public.admin_audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data)
    values(auth.uid(),case when p_action='grant' then 'voucher.granted' else 'voucher.revoked' end,'voucher',voucher_id,
      case when p_action='revoke' then jsonb_build_object('userId',target_user) end,
      case when p_action='grant' then jsonb_build_object('userId',target_user) end);
  end if;
  return jsonb_build_object('ok',true);
end $$;

create function public.manage_vouchers(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.manage_vouchers(p_action,p_data); $$;

revoke all on function private.checkout_normalize_items(jsonb), private.checkout_price_lines(jsonb,boolean),
  private.checkout_coupon_code(jsonb), private.checkout_shipping_fee(uuid,text,boolean,boolean),
  private.checkout_voucher(text,uuid,numeric,boolean), private.checkout_total(numeric,numeric,numeric),
  private.manage_vouchers(text,jsonb), public.manage_vouchers(text,jsonb),
  public.quote_checkout(jsonb,uuid,boolean), public.list_checkout_vouchers(uuid) from public,anon,authenticated,service_role;
grant execute on function private.manage_vouchers(text,jsonb),public.manage_vouchers(text,jsonb) to authenticated;
grant execute on function public.quote_checkout(jsonb,uuid,boolean),public.list_checkout_vouchers(uuid) to service_role;

notify pgrst,'reload schema';
commit;
