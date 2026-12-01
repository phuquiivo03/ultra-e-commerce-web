-- Phase 2 is deliberately separate from catalog V2. Trusted server only.
begin;
alter table public.orders drop constraint orders_idempotency_key_key,
 add column guest_session_hash text, add column guest_proof_hash text;
alter table public.shipping_methods add column regions text[] not null default '{}',
 add column estimate text not null default '';
create table private.checkout_requests (
 scope text not null, idempotency_key uuid not null, request_hash text not null,
 order_id uuid not null references public.orders(id), primary key(scope,idempotency_key)
);
alter table private.checkout_requests enable row level security;
create table private.rate_limits (
 bucket text primary key, window_start timestamptz not null, attempts int not null check(attempts>0)
);
alter table private.rate_limits enable row level security;
create function public.consume_rate_limit(p_bucket text,p_limit int,p_seconds int) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if length(p_bucket)>200 or p_limit not between 1 and 1000 or p_seconds not between 1 and 86400 then raise exception 'INVALID_LIMIT'; end if;
 insert into private.rate_limits(bucket,window_start,attempts) values(p_bucket,clock_timestamp(),1)
 on conflict(bucket) do update set
 attempts=case when private.rate_limits.window_start<clock_timestamp()-make_interval(secs=>p_seconds) then 1 else private.rate_limits.attempts+1 end,
 window_start=case when private.rate_limits.window_start<clock_timestamp()-make_interval(secs=>p_seconds) then clock_timestamp() else private.rate_limits.window_start end
 returning attempts into n;
 return n<=p_limit;
end $$;
-- Results intentionally exclude recipient phone/email/address and guest hashes.
create function private.order_result(p_order uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'code',o.lookup_code,'createdAt',o.created_at,'status',o.status,
 'paymentMethod',o.payment_method,'paymentStatus',o.payment_status,'subtotal',o.subtotal,'shippingFee',o.shipping_fee,
 'discount',o.discount,'total',o.total,'shippingName',s.name,'estimate',s.estimate,
 'items',coalesce((select jsonb_agg(jsonb_build_object('productId',i.product_id,'variantId',i.variant_id,
 'name',i.product_name,'variant',i.variant_name,'sku',i.sku_snapshot,'quantity',i.quantity,
 'unitPrice',i.price,'subtotal',i.price*i.quantity) order by i.id) from public.order_items i where i.order_id=o.id),'[]'))
 from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id where o.id=p_order;
$$;
create function public.create_order(p_request jsonb,p_actor_user uuid,p_guest_session_hash text,p_guest_proof_hash text,p_allow_test boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 normalized jsonb; request_digest text; scope_key text; existing private.checkout_requests;
 shipping public.shipping_methods; row_item record; v public.product_variants; p public.products;
 order_uuid uuid:=gen_random_uuid(); order_code text; subtotal_amount numeric:=0; total_amount numeric;
 item_price numeric; k uuid; address_value text;
begin
 if jsonb_typeof(p_request)<>'object' or jsonb_typeof(p_request->'items')<>'array'
 or jsonb_array_length(p_request->'items') not between 1 and 50 then raise exception 'INVALID_ITEMS'; end if;
 if p_actor_user is null and (p_guest_session_hash !~ '^[a-f0-9]{64}$' or p_guest_proof_hash !~ '^[a-f0-9]{64}$' or p_guest_session_hash is null or p_guest_proof_hash is null)
 then raise exception 'GUEST_CONTEXT_REQUIRED'; end if;
 k:=(p_request->>'idempotencyKey')::uuid;
 if k is null then raise exception 'IDEMPOTENCY_KEY_REQUIRED'; end if;
 if exists(select 1 from jsonb_array_elements(p_request->'items') i where
 jsonb_typeof(i)<>'object' or jsonb_typeof(i->'quantity') is distinct from 'number'
 or (i->>'quantity')::numeric<>trunc((i->>'quantity')::numeric)
 or (i->>'quantity')::numeric not between 1 and 10000
 or coalesce(i->>'variantId','')!~'^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$') then raise exception 'INVALID_LINE'; end if;
 select jsonb_agg(jsonb_build_object('variantId',variant_id,'quantity',quantity) order by variant_id) into normalized from (
 select (i->>'variantId')::uuid variant_id,sum((i->>'quantity')::int) quantity from jsonb_array_elements(p_request->'items') i group by 1) x;
 if exists(select 1 from jsonb_array_elements(normalized) i where (i->>'quantity')::int>10000) then raise exception 'QUANTITY_LIMIT'; end if;
 if p_request->>'paymentMethod' not in ('cod','bank_transfer') or p_request->>'paymentMethod' is null then raise exception 'PAYMENT_METHOD_UNSUPPORTED'; end if;
 if nullif(p_request->>'coupon','') is not null or coalesce((p_request->>'invoice')::boolean,false) then raise exception 'FEATURE_NOT_ENABLED'; end if;
 if length(trim(coalesce(p_request->>'name',''))) not between 2 and 120
 or coalesce(p_request->>'phone','')!~'^(0[0-9]{9}|\+84[0-9]{9})$'
 or length(trim(coalesce(p_request->>'address',''))) not between 5 and 500
 or length(coalesce(p_request->>'note',''))>500 or length(coalesce(p_request->>'email',''))>254
 or length(coalesce(p_request->>'ward','')) not between 2 and 120
 or length(coalesce(p_request->>'city','')) not between 1 and 100 then raise exception 'INVALID_RECIPIENT'; end if;
 if jsonb_typeof(p_request->'expectedTotal') is distinct from 'number'
 or (p_request->>'expectedTotal')::numeric<>trunc((p_request->>'expectedTotal')::numeric)
 or (p_request->>'expectedTotal')::numeric not between 0 and 999999999999 then raise exception 'INVALID_EXPECTED_TOTAL'; end if;
 scope_key:=case when p_actor_user is not null then 'user:'||p_actor_user::text else 'guest:'||p_guest_session_hash end;
 -- Hash the canonical server contract, including expected amount and normalized duplicate lines.
 request_digest:=encode(sha256(convert_to((jsonb_build_object('items',normalized,'name',trim(p_request->>'name'),
 'phone',p_request->>'phone','email',coalesce(p_request->>'email',''),'address',trim(p_request->>'address'),
 'city',p_request->>'city','ward',p_request->>'ward','note',coalesce(p_request->>'note',''),
 'shippingMethodId',p_request->>'shippingMethodId','paymentMethod',p_request->>'paymentMethod',
 'expectedTotal',p_request->'expectedTotal'))::text,'UTF8')),'hex');
 -- Same lock order for every catalog mutation, checkout, and cancellation. See deployment notes.
 perform private.acquire_catalog_lock();
 select * into existing from private.checkout_requests where scope=scope_key and idempotency_key=k;
 if found then
 if existing.request_hash<>request_digest then raise exception 'IDEMPOTENCY_PAYLOAD_CHANGED'; end if;
 return private.order_result(existing.order_id);
 end if;
 select * into shipping from public.shipping_methods where id=(p_request->>'shippingMethodId')::uuid for share;
 if not found or not shipping.is_active or (shipping.is_test and not p_allow_test)
 or not (p_request->>'city'=any(shipping.regions)) then raise exception 'SHIPPING_UNAVAILABLE'; end if;
 perform p1.id from public.products p1 where p1.id in (
 select v1.product_id from public.product_variants v1 join jsonb_array_elements(normalized) i on v1.id=(i->>'variantId')::uuid) order by p1.id for update;
 perform v1.id from public.product_variants v1 join jsonb_array_elements(normalized) i on v1.id=(i->>'variantId')::uuid order by v1.id for update of v1;
 for row_item in select (i->>'variantId')::uuid variant_id,(i->>'quantity')::int quantity from jsonb_array_elements(normalized) i order by 1 loop
 select * into v from public.product_variants where id=row_item.variant_id;
 if not found or not v.is_active then raise exception 'VARIANT_UNAVAILABLE'; end if;
 select * into p from public.products where id=v.product_id;
 if p.status<>'active' or not public.category_is_visible(p.category_id) or (not p.data_verified and not p_allow_test) then raise exception 'PRODUCT_UNAVAILABLE'; end if;
 perform private.validate_product(p.id);
 if row_item.quantity<v.min_order_qty or (row_item.quantity-v.min_order_qty)%v.quantity_step<>0 then raise exception 'QUANTITY_RULE'; end if;
 if v.stock<row_item.quantity then raise exception 'INSUFFICIENT_STOCK'; end if;
 select coalesce((select t.price from public.price_tiers t where t.variant_id=v.id and t.min_qty<=row_item.quantity order by t.min_qty desc limit 1),v.price) into item_price;
 subtotal_amount:=subtotal_amount+item_price*row_item.quantity;
 end loop;
 total_amount:=subtotal_amount+shipping.fee;
 if total_amount>999999999999 then raise exception 'TOTAL_LIMIT'; end if;
 if total_amount<>(p_request->>'expectedTotal')::numeric then raise exception 'PRICE_CHANGED'; end if;
 order_code:='MM-'||upper(encode(extensions.gen_random_bytes(16),'hex'));
 address_value:=trim(p_request->>'address')||', '||(p_request->>'ward')||', '||(p_request->>'city');
 insert into public.orders(id,lookup_code,user_id,customer_name,phone,email,address,payment_method,subtotal,shipping_fee,discount,total,note,
 idempotency_key,request_hash,inventory_status,shipping_method_id,guest_session_hash,guest_proof_hash)
 values(order_uuid,order_code,p_actor_user,trim(p_request->>'name'),p_request->>'phone',nullif(p_request->>'email',''),address_value,
 p_request->>'paymentMethod',subtotal_amount,shipping.fee,0,total_amount,nullif(p_request->>'note',''),k,request_digest,'deducted',shipping.id,
 case when p_actor_user is null then p_guest_session_hash end,case when p_actor_user is null then p_guest_proof_hash end);
 for row_item in select (i->>'variantId')::uuid variant_id,(i->>'quantity')::int quantity from jsonb_array_elements(normalized) i order by 1 loop
 select * into v from public.product_variants where id=row_item.variant_id;
 select * into p from public.products where id=v.product_id;
 select coalesce((select t.price from public.price_tiers t where t.variant_id=v.id and t.min_qty<=row_item.quantity order by t.min_qty desc limit 1),v.price) into item_price;
 insert into public.order_items(order_id,product_id,variant_id,product_name,variant_name,sku_snapshot,price,quantity)
 values(order_uuid,p.id,v.id,p.name,v.name,v.sku,item_price,row_item.quantity);
 update public.product_variants set stock=stock-row_item.quantity where id=v.id;
 end loop;
 insert into private.checkout_requests(scope,idempotency_key,request_hash,order_id) values(scope_key,k,request_digest,order_uuid);
 return private.order_result(order_uuid);
end $$;
-- The cookie session or explicit high entropy proof authorizes access; phone is never a credential.
create function private.authorized_order(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns uuid
language sql stable security definer set search_path='' as $$
 select id from public.orders o where o.lookup_code=p_code and (
 (p_actor_user is not null and o.user_id=p_actor_user) or
 (o.user_id is null and ((p_session_hash is not null and o.guest_session_hash=p_session_hash)
 or (p_proof_hash is not null and o.guest_proof_hash=p_proof_hash))));
$$;
create function public.get_order(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.order_result(private.authorized_order(p_code,p_actor_user,p_session_hash,p_proof_hash));
$$;
create function public.cancel_order(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare oid uuid; o public.orders; line record;
begin
 perform private.acquire_catalog_lock();
 oid:=private.authorized_order(p_code,p_actor_user,p_session_hash,p_proof_hash);
 if oid is null then raise exception 'ORDER_NOT_FOUND'; end if;
 select * into o from public.orders where id=oid for update;
 if o.status='cancelled' and o.inventory_status='restored' then return private.order_result(oid); end if;
 if o.inventory_status='legacy' then raise exception 'LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION'; end if;
 if o.status not in ('new','confirmed') or o.payment_status='paid' or o.inventory_status<>'deducted' then raise exception 'ORDER_NOT_CANCELLABLE'; end if;
 perform p.id from public.products p where p.id in(select i.product_id from public.order_items i where i.order_id=oid) order by p.id for update;
 perform v.id from public.product_variants v where v.id in(select i.variant_id from public.order_items i where i.order_id=oid) order by v.id for update;
 if exists(select 1 from public.order_items where order_id=oid and variant_id is null) then raise exception 'MISSING_VARIANT_MANUAL_RECONCILIATION'; end if;
 for line in select variant_id,sum(quantity)::int quantity from public.order_items where order_id=oid group by variant_id order by variant_id loop
 update public.product_variants set stock=stock+line.quantity where id=line.variant_id;
 end loop;
 update public.orders set status='cancelled',inventory_status='restored' where id=oid;
 return private.order_result(oid);
end $$;
-- Remove interim phone lookup completely, including service-role use.
drop function public.lookup_order(text,text);
-- Every new order line, including trusted imports, requires complete immutable snapshot identifiers.
create function private.guard_order_snapshot() returns trigger language plpgsql set search_path='' as $$
begin
 if new.product_id is null or nullif(trim(new.sku_snapshot),'') is null or new.price<0 or new.quantity<1 then raise exception 'ORDER_SNAPSHOT_REQUIRED'; end if;
 return new;
end $$;
create trigger order_snapshot_required before insert on public.order_items for each row execute function private.guard_order_snapshot();
-- Definer trigger context is needed for derived stats under column-restricted review submissions.
create or replace function public.on_review_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' then perform public.recompute_product_stats(old.product_id); end if;
 if tg_op<>'DELETE' then perform public.recompute_product_stats(new.product_id); end if;
 return null;
end $$;
-- Paid state and payment-provider updates have no client grants or API route.
revoke all on function public.create_order(jsonb,uuid,text,text,boolean),public.cancel_order(text,uuid,text,text),public.get_order(text,uuid,text,text),public.consume_rate_limit(text,int,int) from public,anon,authenticated;
grant execute on function public.create_order(jsonb,uuid,text,text,boolean),public.cancel_order(text,uuid,text,text),public.get_order(text,uuid,text,text),public.consume_rate_limit(text,int,int) to service_role;
revoke all on all functions in schema private from public,anon,authenticated;
revoke all on all tables in schema private from public,anon,authenticated;
-- Seed registry is private and never confers ownership of pre-existing live records.
create table private.seed_records(table_name text not null,record_id uuid not null,owner text not null,content_hash text not null,primary key(table_name,record_id));
alter table private.seed_records enable row level security;
commit;
