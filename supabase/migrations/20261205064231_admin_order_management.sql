begin;

-- Extend fulfillment without rewriting historical states or inventing timestamps.
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('new','confirmed','packing','shipping','delivered','cancelled'));
alter table public.orders
  add column confirmed_at timestamptz,
  add column packing_at timestamptz,
  add column shipped_at timestamptz,
  add column delivered_at timestamptz,
  add column cancelled_at timestamptz,
  add column cancellation_reason text,
  add column cancelled_by uuid references auth.users(id) on delete set null,
  add column updated_at timestamptz,
  add column version bigint not null default 0;
alter table public.order_items add column image_snapshot text;

create table public.order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  author_id uuid references auth.users(id) on delete set null,
  author_name_snapshot text not null,
  content text not null check (length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create table public.order_activity_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  event_type text not null check (event_type in ('created','confirmed','packing','shipping','delivered','cancelled','payment_confirmed','note_added')),
  actor_type text not null check (actor_type in ('system','customer','staff','guest')),
  actor_id uuid references auth.users(id) on delete set null,
  actor_name_snapshot text not null,
  previous_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default clock_timestamp()
);
create table public.order_payment_confirmations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  payment_method text not null check (payment_method in ('bank_transfer','cod')),
  amount numeric(12,0) not null check (amount>=0),
  transaction_reference text,
  receiving_account_scope text,
  confirmation_source text not null default 'manual' check (confirmation_source='manual'),
  confirmed_by uuid references auth.users(id) on delete set null,
  actor_name_snapshot text not null,
  confirmed_at timestamptz not null default clock_timestamp(),
  verification_note text check (length(verification_note)<=2000),
  created_at timestamptz not null default clock_timestamp(),
  check ((payment_method='bank_transfer' and transaction_reference is not null and receiving_account_scope is not null and length(transaction_reference) between 1 and 160 and receiving_account_scope='store_bank_transfer')
    or (payment_method='cod' and transaction_reference is null and receiving_account_scope is null))
);
-- One receiving scope for the existing storefront bank account. References are
-- canonicalized by the RPC; clients cannot choose a new scope to evade uniqueness.
create unique index order_payment_reference_unique on public.order_payment_confirmations(receiving_account_scope,transaction_reference)
  where transaction_reference is not null;
create index order_notes_history_idx on public.order_notes(order_id,created_at desc,id desc);
create index order_activity_history_idx on public.order_activity_logs(order_id,created_at desc,id desc);
create index order_notes_author_idx on public.order_notes(author_id);
create index order_activity_actor_idx on public.order_activity_logs(actor_id);
create index order_payment_actor_idx on public.order_payment_confirmations(confirmed_by);
create index orders_cancelled_by_idx on public.orders(cancelled_by);
create index orders_created_id_idx on public.orders(created_at desc,id desc);
create index orders_total_id_idx on public.orders(total desc,id desc);
create index orders_delivered_idx on public.orders(delivered_at) where delivered_at is not null;
create index orders_payment_created_idx on public.orders(payment_status,created_at desc);

insert into public.permissions(name,description) values
 ('orders.read','Đọc đơn hàng và thông tin liên hệ'),
 ('orders.confirm','Xác nhận đơn hàng'),('orders.pack','Đóng gói đơn hàng'),
 ('orders.ship','Bàn giao vận chuyển'),('orders.complete','Xác nhận giao hàng'),
 ('orders.cancel','Hủy đơn hàng chưa thanh toán'),
 ('orders.notes.read','Đọc ghi chú nội bộ'),('orders.notes.manage','Thêm ghi chú nội bộ'),
 ('orders.payment.manage','Xác nhận tiền thực nhận'),('orders.activity.read','Đọc lịch sử xử lý')
on conflict(name) do nothing;
insert into public.roles(name,description) values ('order_manager','Xử lý đơn hàng; không xác nhận tiền hoặc hủy đơn') on conflict(name) do nothing;
insert into public.role_permissions(role_id,permission_id)
 select r.id,p.id from public.roles r cross join public.permissions p
 where (r.name='admin' and p.name like 'orders.%')
 or (r.name='order_manager' and p.name in ('admin.access','orders.read','orders.confirm','orders.pack','orders.ship','orders.complete','orders.notes.read','orders.notes.manage','orders.activity.read'))
on conflict do nothing;

-- No broad order SELECT/UPDATE grant and no changes to customer ownership fences.
-- New tables are private even through direct REST; only checked RPCs cross RLS.
alter table public.order_notes enable row level security;
alter table public.order_activity_logs enable row level security;
alter table public.order_payment_confirmations enable row level security;
revoke all on public.order_notes,public.order_activity_logs,public.order_payment_confirmations from public,anon,authenticated,service_role;
do $$ declare t text; begin
 foreach t in array array['order_notes','order_activity_logs','order_payment_confirmations'] loop
  execute format('create policy oms_no_client_access on public.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $$;

create function private.require_order_permission(p_permission text) returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.has_permission('admin.access')
 or not public.has_permission('orders.read') or not public.has_permission(p_permission)
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
end $$;
create function private.order_actor_name() returns text
language sql stable security definer set search_path='' as $$
 select coalesce(nullif(trim(p.full_name),''),'Nhân viên') from (select auth.uid() id) u left join public.profiles p on p.id=u.id;
$$;
create function private.order_created_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,new_status,created_at)
 values(new.id,'created',case when new.user_id is null then 'guest' else 'customer' end,new.user_id,'Khách hàng',new.status,new.created_at);
 return new;
end $$;
create trigger oms_order_created after insert on public.orders for each row execute function private.order_created_event();
-- Capture the image for future purchases; old items use a visual catalog fallback.
create function private.order_item_image_snapshot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.image_snapshot is null then
  select i.url into new.image_snapshot from public.product_images i where i.product_id=new.product_id
   and (i.variant_id=new.variant_id or i.variant_id is null)
   order by (i.variant_id is not null) desc,i.sort_order,i.id limit 1;
 end if;
 return new;
end $$;
create trigger oms_item_image before insert on public.order_items for each row execute function private.order_item_image_snapshot();

-- Single inventory-restoration implementation for staff and existing customer RPC.
-- Caller must authorize ownership/permission. This helper has no client EXECUTE.
create function private.cancel_order_core(p_id uuid,p_actor uuid,p_staff boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders; line record;
begin
 perform private.acquire_catalog_lock();
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND'; end if;
 if o.status='cancelled' and o.inventory_status='restored' then return; end if;
 if p_staff then perform private.require_order_permission('orders.cancel'); end if;
 if o.status not in ('new','confirmed','packing') or (not p_staff and o.status='packing')
 or o.payment_status='paid' then raise exception 'ORDER_NOT_CANCELLABLE'; end if;
 if o.inventory_status<>'deducted' then raise exception 'LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 1000 then raise exception 'CANCELLATION_REASON_REQUIRED'; end if;
 perform p.id from public.products p where p.id in(select i.product_id from public.order_items i where i.order_id=p_id) order by p.id for update;
 perform v.id from public.product_variants v where v.id in(select i.variant_id from public.order_items i where i.order_id=p_id) order by v.id for update;
 if exists(select 1 from public.order_items where order_id=p_id and variant_id is null) then raise exception 'MISSING_VARIANT_MANUAL_RECONCILIATION'; end if;
 for line in select variant_id,sum(quantity)::int quantity from public.order_items where order_id=p_id group by variant_id order by variant_id loop
  update public.product_variants set stock=stock+line.quantity where id=line.variant_id;
  if not found then raise exception 'MISSING_VARIANT_MANUAL_RECONCILIATION'; end if;
 end loop;
 update public.orders set status='cancelled',inventory_status='restored',cancelled_at=clock_timestamp(),
 cancellation_reason=trim(p_reason),cancelled_by=p_actor,updated_at=clock_timestamp(),version=version+1 where id=p_id;
 insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,previous_status,new_status,metadata)
 values(p_id,'cancelled',case when p_staff then 'staff' when p_actor is null then 'guest' else 'customer' end,p_actor,
 case when p_staff then private.order_actor_name() else 'Khách hàng' end,o.status,'cancelled',jsonb_build_object('reason',trim(p_reason)));
end $$;
create or replace function public.cancel_order(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare oid uuid;
begin
 perform private.acquire_catalog_lock();
 oid:=private.authorized_order(p_code,p_actor_user,p_session_hash,p_proof_hash);
 if oid is null then raise exception 'ORDER_NOT_FOUND'; end if;
 perform private.cancel_order_core(oid,p_actor_user,false,'Khách hàng yêu cầu hủy đơn hàng.');
 return private.order_result(oid);
end $$;

create function private.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders; target text; needed text; amount numeric; reference text; note text; record_id uuid;
begin
 needed:=case p_action when 'confirm' then 'orders.confirm' when 'pack' then 'orders.pack'
 when 'ship' then 'orders.ship' when 'complete' then 'orders.complete' when 'cancel' then 'orders.cancel'
 when 'payment' then 'orders.payment.manage' when 'note' then 'orders.notes.manage' end;
 if needed is null then raise exception 'INVALID_ACTION'; end if;
 perform private.require_order_permission(needed);
 -- Match checkout/catalog/cancellation lock order, including status-stat triggers.
 perform private.acquire_catalog_lock();
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 perform private.require_order_permission(needed);
 if p_version is null or o.version<>p_version then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'INVALID_PAYLOAD'; end if;
 if p_action='cancel' then
  perform private.cancel_order_core(p_id,auth.uid(),true,p_payload->>'reason');
  return jsonb_build_object('id',p_id,'version',o.version+1);
 elsif p_action='note' then
  note:=trim(p_payload->>'content');
  if note is null or length(note) not between 1 and 2000 then raise exception 'INVALID_NOTE'; end if;
  insert into public.order_notes(order_id,author_id,author_name_snapshot,content)
   values(p_id,auth.uid(),private.order_actor_name(),note) returning id into record_id;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
   values(p_id,'note_added','staff',auth.uid(),private.order_actor_name(),jsonb_build_object('noteId',record_id));
 elsif p_action='payment' then
  if o.status='cancelled' then raise exception 'ORDER_NOT_PAYABLE'; end if;
  if o.payment_status='paid' or exists(select 1 from public.order_payment_confirmations where order_id=p_id) then raise exception 'PAYMENT_ALREADY_CONFIRMED'; end if;
  if o.payment_method not in ('bank_transfer','cod') then raise exception 'UNSUPPORTED_PAYMENT_METHOD'; end if;
  if o.payment_method='cod' and o.status<>'delivered' then raise exception 'COD_REQUIRES_DELIVERY'; end if;
  if jsonb_typeof(p_payload->'amount') is distinct from 'number' then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
  amount:=(p_payload->>'amount')::numeric;
  if amount<>o.total or amount<>trunc(amount) then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
  if p_payload->'verified' is distinct from 'true'::jsonb then raise exception 'PAYMENT_VERIFICATION_REQUIRED'; end if;
  reference:=upper(regexp_replace(trim(p_payload->>'reference'),'[[:space:]]','','g'));
  if o.payment_method='bank_transfer' and (reference is null or length(reference) not between 1 and 160 or reference !~ '^[A-Z0-9._/-]+$') then raise exception 'PAYMENT_REFERENCE_REQUIRED'; end if;
  note:=nullif(trim(p_payload->>'note'),'');
  if length(note)>2000 then raise exception 'INVALID_NOTE'; end if;
  insert into public.order_payment_confirmations(order_id,payment_method,amount,transaction_reference,receiving_account_scope,confirmed_by,actor_name_snapshot,verification_note)
   values(p_id,o.payment_method,amount,case when o.payment_method='bank_transfer' then reference end,
    case when o.payment_method='bank_transfer' then 'store_bank_transfer' end,auth.uid(),private.order_actor_name(),note) returning id into record_id;
  update public.orders set payment_status='paid' where id=p_id;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
   values(p_id,'payment_confirmed','staff',auth.uid(),private.order_actor_name(),jsonb_build_object('paymentId',record_id,'amount',amount,'method',o.payment_method));
 else
  target:=case p_action when 'confirm' then 'confirmed' when 'pack' then 'packing' when 'ship' then 'shipping' when 'complete' then 'delivered' end;
  if not ((o.status='new' and target='confirmed') or (o.status='confirmed' and target='packing')
    or (o.status='packing' and target='shipping') or (o.status='shipping' and target='delivered')) then raise exception 'INVALID_TRANSITION'; end if;
  if o.inventory_status<>'deducted' then raise exception 'LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION'; end if;
  if o.payment_method='bank_transfer' and o.payment_status<>'paid' then raise exception 'BANK_PAYMENT_REQUIRED'; end if;
  if o.payment_method not in ('cod','bank_transfer') then raise exception 'UNSUPPORTED_PAYMENT_METHOD'; end if;
  update public.orders set status=target,
   confirmed_at=case when target='confirmed' then clock_timestamp() else confirmed_at end,
   packing_at=case when target='packing' then clock_timestamp() else packing_at end,
   shipped_at=case when target='shipping' then clock_timestamp() else shipped_at end,
   delivered_at=case when target='delivered' then clock_timestamp() else delivered_at end where id=p_id;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,previous_status,new_status)
   values(p_id,target,'staff',auth.uid(),private.order_actor_name(),o.status,target);
 end if;
 update public.orders set version=version+1,updated_at=clock_timestamp() where id=p_id;
 return jsonb_build_object('id',p_id,'version',o.version+1);
end $$;
create function public.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_mutate_order(p_id,p_version,p_action,p_payload); $$;

create function private.admin_order_history(p_id uuid,p_kind text,p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.require_order_permission(case p_kind when 'notes' then 'orders.notes.read' when 'activity' then 'orders.activity.read' else '' end);
 if p_offset is null or p_offset not between 0 and 1000000 then raise exception 'INVALID_FILTER'; end if;
 if p_kind='notes' then
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc)
    from (select id,author_name_snapshot,content,created_at from public.order_notes where order_id=p_id order by created_at desc,id desc limit 50 offset p_offset) n),'[]'),
    'total',(select count(*) from public.order_notes where order_id=p_id)) into result;
 else
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc,a.id desc)
    from (select id,event_type,actor_type,actor_name_snapshot,previous_status,new_status,metadata,created_at from public.order_activity_logs where order_id=p_id order by created_at desc,id desc limit 50 offset p_offset) a),'[]'),
    'total',(select count(*) from public.order_activity_logs where order_id=p_id)) into result;
 end if;
 return result;
end $$;
create function public.admin_order_history(p_id uuid,p_kind text,p_offset int default 0) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_history(p_id,p_kind,p_offset); $$;

create function private.admin_order_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.require_order_permission('orders.read');
 select jsonb_build_object('id',o.id,'lookup_code',o.lookup_code,'created_at',o.created_at,'updated_at',o.updated_at,'version',o.version,
 'status',o.status,'payment_status',o.payment_status,'payment_method',o.payment_method,'customer_name',o.customer_name,'phone',o.phone,'email',o.email,
 'address',o.address,'is_guest',o.user_id is null,'note',o.note,'subtotal',o.subtotal,'shipping_fee',o.shipping_fee,'discount',o.discount,'total',o.total,
 'inventory_status',o.inventory_status,'confirmed_at',o.confirmed_at,'packing_at',o.packing_at,'shipped_at',o.shipped_at,'delivered_at',o.delivered_at,
 'cancelled_at',o.cancelled_at,'cancellation_reason',o.cancellation_reason,'shipping_name',s.name,'shipping_estimate',s.estimate,'shipping_is_test',s.is_test,
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'product_name',i.product_name,'variant_name',i.variant_name,'sku_snapshot',i.sku_snapshot,
  'price',i.price,'quantity',i.quantity,'image',coalesce(i.image_snapshot,(select pi.url from public.product_images pi where pi.product_id=i.product_id
  and (pi.variant_id=i.variant_id or pi.variant_id is null) order by (pi.variant_id is not null) desc,pi.sort_order,pi.id limit 1))) order by i.id)
  from public.order_items i where i.order_id=o.id),'[]'),
 'payment',(select jsonb_build_object('amount',p.amount,'transaction_reference',p.transaction_reference,'confirmed_at',p.confirmed_at,
  'actor_name_snapshot',p.actor_name_snapshot,'verification_note',case when public.has_permission('orders.notes.read') then p.verification_note end)
  from public.order_payment_confirmations p where p.order_id=o.id),
 'notes',case when public.has_permission('orders.notes.read') then private.admin_order_history(o.id,'notes',0) end,
 'activity',case when public.has_permission('orders.activity.read') then private.admin_order_history(o.id,'activity',0) end)
 into result from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id where o.id=p_id;
 return result;
end $$;
create function public.admin_order_detail(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_detail(p_id); $$;

-- One statement snapshot for matching rows, tab counts and global operational
-- statistics. Literal search uses position(), never dynamic SQL/PostgREST syntax.
create function private.admin_order_list(p_filters jsonb,p_search text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare st text:=nullif(p_filters->>'status',''); pay text:=nullif(p_filters->>'paymentStatus','');
 method text:=nullif(p_filters->>'paymentMethod',''); shipping uuid; start_day date; end_day date;
 sort_key text:=coalesce(p_filters->>'sort','newest'); page_number int:=coalesce((p_filters->>'page')::int,1);
 page_size int:=coalesce((p_filters->>'pageSize')::int,20); metric text:=nullif(p_filters->>'metric',''); result jsonb;
begin
 perform private.require_order_permission('orders.read');
 if jsonb_typeof(p_filters) is distinct from 'object' or p_search is null or length(p_search)>160
 or (st is not null and st not in ('new','confirmed','packing','shipping','delivered','cancelled'))
 or (pay is not null and pay not in ('pending','paid','failed'))
 or (method is not null and method not in ('cod','bank_transfer','store'))
 or sort_key not in ('newest','oldest','total_desc','total_asc') or page_size not in (20,50,100) or page_number not between 1 and 1000000
 or (metric is not null and metric not in ('created_today','delivered_today')) then raise exception 'INVALID_FILTER'; end if;
 shipping:=nullif(p_filters->>'shippingMethod','')::uuid;
 start_day:=nullif(p_filters->>'from','')::date; end_day:=nullif(p_filters->>'to','')::date;
 if start_day>end_day then raise exception 'INVALID_FILTER'; end if;
 with bounds as (
  select date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh' first,
   (date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh')+interval '1 day') at time zone 'Asia/Ho_Chi_Minh' last
 ), filtered as materialized (
  select o.id,o.lookup_code,o.created_at,o.customer_name,o.phone,o.user_id is null is_guest,o.total,o.payment_method,o.payment_status,o.status,o.shipping_method_id,o.version,o.inventory_status
  from public.orders o cross join bounds b where
   (pay is null or o.payment_status=pay) and (method is null or o.payment_method=method) and (shipping is null or o.shipping_method_id=shipping)
   and (start_day is null or o.created_at>=start_day::timestamp at time zone 'Asia/Ho_Chi_Minh')
   and (end_day is null or o.created_at<(end_day+1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
   and (metric is null or (metric='created_today' and o.created_at>=b.first and o.created_at<b.last)
    or (metric='delivered_today' and o.delivered_at>=b.first and o.delivered_at<b.last))
   and (trim(p_search)='' or position(lower(trim(p_search)) in lower(o.lookup_code))>0 or position(lower(trim(p_search)) in lower(o.customer_name))>0
    or position(trim(p_search) in o.phone)>0 or position(lower(trim(p_search)) in lower(coalesce(o.email,'')))>0)
 ), matching as materialized (select * from filtered where st is null or status=st), paged as (
  select * from matching order by
   case when sort_key='newest' then created_at end desc,case when sort_key='oldest' then created_at end asc,
   case when sort_key='total_desc' then total end desc,case when sort_key='total_asc' then total end asc,id desc
   limit page_size offset (page_number-1)*page_size
 ), rows as (
  select p.*,s.name shipping_name,(select count(*) from public.order_items i where i.order_id=p.id) item_count,
   (select coalesce(sum(i.quantity),0) from public.order_items i where i.order_id=p.id) quantity
   from paged p left join public.shipping_methods s on s.id=p.shipping_method_id
 ), stats as (
  select count(*) filter(where o.created_at>=b.first and o.created_at<b.last) created_today,
   count(*) filter(where o.status='new') new,count(*) filter(where o.status='confirmed') confirmed,
   count(*) filter(where o.status='packing') packing,count(*) filter(where o.status='shipping') shipping,
   count(*) filter(where o.delivered_at>=b.first and o.delivered_at<b.last) delivered_today,
   count(*) filter(where o.status='delivered' and o.delivered_at is null) delivered_unknown
   from public.orders o cross join bounds b
 )
 select jsonb_build_object('orders',coalesce((select jsonb_agg(to_jsonb(r) order by
  case when sort_key='newest' then r.created_at end desc,case when sort_key='oldest' then r.created_at end asc,
  case when sort_key='total_desc' then r.total end desc,case when sort_key='total_asc' then r.total end asc,r.id desc) from rows r),'[]'),
 'total',(select count(*) from matching),'counts',coalesce((select jsonb_object_agg(status,n) from (select status,count(*) n from filtered group by status) c),'{}'),
 'stats',(select to_jsonb(stats) from stats),'shippingMethods',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name) from public.shipping_methods),'[]')) into result;
 return result;
end $$;
create function public.admin_order_list(p_filters jsonb,p_search text default '') returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_list(p_filters,p_search); $$;

-- Customer DTO includes only safe milestone data; never notes, actors or logs.
create or replace function private.authorized_order_details(p_order uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.order_result(o.id)||jsonb_build_object('recipientName',o.customer_name,'phone',o.phone,'address',o.address,'note',o.note,
 'canCancel',o.status in ('new','confirmed') and o.payment_status<>'paid' and o.inventory_status='deducted'
 and not exists(select 1 from public.order_items i where i.order_id=o.id and i.variant_id is null),
 'shippingIsTest',coalesce(s.is_test,false),'confirmedAt',o.confirmed_at,'packingAt',o.packing_at,'shippedAt',o.shipped_at,'deliveredAt',o.delivered_at,
 'cancelledAt',o.cancelled_at,'cancellationReason',case when o.cancelled_by=o.user_id then o.cancellation_reason end)
 from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id where o.id=p_order;
$$;

revoke all on function private.require_order_permission(text),private.order_actor_name(),private.order_created_event(),private.order_item_image_snapshot(),
 private.cancel_order_core(uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
revoke all on function private.admin_mutate_order(uuid,bigint,text,jsonb),private.admin_order_history(uuid,text,int),private.admin_order_detail(uuid),private.admin_order_list(jsonb,text),
 public.admin_mutate_order(uuid,bigint,text,jsonb),public.admin_order_history(uuid,text,int),public.admin_order_detail(uuid),public.admin_order_list(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function private.admin_mutate_order(uuid,bigint,text,jsonb),private.admin_order_history(uuid,text,int),private.admin_order_detail(uuid),private.admin_order_list(jsonb,text),
 public.admin_mutate_order(uuid,bigint,text,jsonb),public.admin_order_history(uuid,text,int),public.admin_order_detail(uuid),public.admin_order_list(jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
