begin;

alter table public.orders
 add column packed_at timestamptz,
 add column packed_by uuid references auth.users(id) on delete set null;
create index orders_packed_by_idx on public.orders(packed_by);

create table public.order_item_packing_checks (
 id uuid primary key default gen_random_uuid(),
 order_item_id uuid not null unique references public.order_items(id) on delete restrict,
 checked_quantity integer not null default 0 check(checked_quantity>=0),
 discrepancy_type text check(discrepancy_type in ('quantity','component','variant','damaged','other')),
 discrepancy_note text check(length(discrepancy_note) between 1 and 1000),
 checked_by uuid references auth.users(id) on delete set null,
 checked_at timestamptz,
 updated_at timestamptz not null default clock_timestamp(),
 version bigint not null default 0,
 check((discrepancy_type is null)=(discrepancy_note is null))
);
create index packing_checked_by_idx on public.order_item_packing_checks(checked_by);
create table public.order_shipments (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.orders(id) on delete restrict,
 delivery_kind text not null check(delivery_kind in ('carrier','local','pickup')),
 carrier_name text not null check(length(trim(carrier_name)) between 1 and 100),
 tracking_number text check(length(tracking_number) between 1 and 160),
 tracking_url text,
 estimated_delivery_at timestamptz,
 handed_over_at timestamptz not null default clock_timestamp(),
 delivered_at timestamptz,
 internal_note text check(length(internal_note)<=2000),
 created_by uuid references auth.users(id) on delete set null,
 updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 check(delivery_kind<>'carrier' or tracking_number is not null)
);
create unique index shipment_carrier_tracking_unique on public.order_shipments(lower(trim(carrier_name)),lower(trim(tracking_number))) where tracking_number is not null;
create index shipment_created_by_idx on public.order_shipments(created_by);
create index shipment_updated_by_idx on public.order_shipments(updated_by);

alter table public.order_activity_logs drop constraint order_activity_logs_event_type_check;
alter table public.order_activity_logs add constraint order_activity_logs_event_type_check check(event_type in
 ('created','confirmed','packing','shipping','delivered','cancelled','payment_confirmed','note_added',
 'packing_checked','packing_discrepancy','packing_resolved','packing_completed','packing_reopened','shipment_updated','email_retry','email_resend'));

create table public.order_email_outbox (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete restrict,
 event_id uuid not null unique references public.order_activity_logs(id) on delete restrict,
 email_type text not null check(email_type in ('confirmed','shipping','delivered','cancelled')),
 recipient text not null,
 template_payload jsonb not null check(jsonb_typeof(template_payload)='object'),
 status text not null default 'pending' check(status in ('pending','processing','sent','failed')),
 attempt_count integer not null default 0,
 retry_until_attempt integer not null default 10,
 retry_base_attempt_count integer not null default 0,
 next_attempt_at timestamptz not null default clock_timestamp(),
 first_attempt_at timestamptz,
 last_attempt_at timestamptz,
 processing_started_at timestamptz,
 processing_token uuid,
 provider_message_id text,
 last_error_code text,
 created_at timestamptz not null default clock_timestamp(),
 sent_at timestamptz
);
create index order_email_due_idx on public.order_email_outbox(next_attempt_at,id) where status in ('pending','processing');
create index order_email_history_idx on public.order_email_outbox(order_id,created_at desc,id desc);
create table public.order_export_logs (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references auth.users(id) on delete set null,
 scope text not null check(scope in ('selected','filtered')),
 order_count integer not null check(order_count between 1 and 5000),
 created_at timestamptz not null default clock_timestamp()
);
create index order_export_actor_idx on public.order_export_logs(actor_id);

insert into public.permissions(name,description) values
 ('orders.bulk.confirm','Xác nhận nhiều đơn hàng'),('orders.bulk.pack','Bắt đầu đóng gói nhiều đơn hàng'),
 ('orders.picking.read','Tạo phiếu lấy hàng'),('orders.packing.manage','Kiểm tra và hoàn tất đóng gói'),
 ('orders.packing.reopen','Mở lại đóng gói'),('orders.shipments.read','Đọc thông tin vận đơn nội bộ'),
 ('orders.shipments.manage','Ghi và sửa vận đơn'),('orders.print','In chứng từ đơn hàng'),
 ('orders.export','Xuất Excel đơn hàng'),('orders.export.pii','Xuất email và địa chỉ khách hàng'),
 ('orders.email.read','Đọc lịch sử gửi email'),('orders.email.retry','Thử lại email thất bại'),
 ('orders.email.resend','Chủ động gửi lại thông báo') on conflict(name) do nothing;
insert into public.role_permissions(role_id,permission_id)
 select r.id,p.id from public.roles r cross join public.permissions p where
 (r.name='admin' and p.name like 'orders.%') or
 (r.name='order_manager' and p.name in ('orders.bulk.confirm','orders.bulk.pack','orders.picking.read','orders.packing.manage','orders.shipments.read','orders.shipments.manage','orders.print'))
 on conflict do nothing;

-- Private tables have no client table grants, including service_role. All access
-- goes through checked invoker facades and narrow private definer functions.
do $$ declare t text; begin
 foreach t in array array['order_item_packing_checks','order_shipments','order_email_outbox','order_export_logs'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('create policy p1_no_client_access on public.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $$;

create function private.safe_tracking_url(p_url text) returns boolean
language sql immutable set search_path='' as $$
 select p_url is null or (length(p_url)<=1000 and p_url ~ '^https://([a-z0-9-]+\.)*(ghn\.vn|ghn\.online|giaohangtietkiem\.vn|viettelpost\.vn|vnpost\.vn|jtexpress\.vn|ninjavan\.co|best-inc\.vn|spx\.vn)(/[^[:space:]<>"\\]*)?$');
$$;
alter table public.order_shipments add constraint shipment_safe_url check(private.safe_tracking_url(tracking_url));

create function private.p1_order_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status and new.status='shipping' then
  if old.status<>'packing' or old.packed_at is null then raise exception 'PACKING_INCOMPLETE'; end if;
  if not exists(select 1 from public.order_shipments where order_id=new.id) then raise exception 'SHIPMENT_REQUIRED'; end if;
 end if;
 return new;
end $$;
create trigger p1_order_guard before update of status on public.orders for each row execute function private.p1_order_guard();
create function private.p1_order_milestones() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='packing' and old.status is distinct from new.status then
  insert into public.order_item_packing_checks(order_item_id) select id from public.order_items where order_id=new.id on conflict(order_item_id) do nothing;
 elsif new.status='delivered' and old.status is distinct from new.status then
  update public.order_shipments set delivered_at=new.delivered_at,updated_at=clock_timestamp() where order_id=new.id;
 end if;
 return new;
end $$;
create trigger p1_order_milestones after update of status on public.orders for each row execute function private.p1_order_milestones();
-- Existing packing orders start incomplete. Historical shipped/delivered orders
-- are not backfilled and no historical emails are scheduled.
insert into public.order_item_packing_checks(order_item_id)
 select i.id from public.order_items i join public.orders o on o.id=i.order_id where o.status='packing' on conflict do nothing;

create function private.order_notification_payload(p_id uuid,p_type text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('code',o.lookup_code,'customerName',o.customer_name,'createdAt',o.created_at,
 'total',o.total,'paymentPaid',o.payment_status='paid','paymentMethod',o.payment_method,
 'reason',case when p_type='cancelled' then 'Đơn hàng đã được hủy. Vui lòng liên hệ cửa hàng nếu cần thêm thông tin.' end,
 'shipment',(select jsonb_build_object('carrier',s.carrier_name,'trackingNumber',s.tracking_number,'trackingUrl',s.tracking_url,'estimatedDeliveryAt',s.estimated_delivery_at) from public.order_shipments s where s.order_id=o.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('name',i.product_name,'variant',i.variant_name,'sku',i.sku_snapshot,'quantity',i.quantity,'unitPrice',i.price) order by i.id),'[]') from public.order_items i where i.order_id=o.id))
 from public.orders o where o.id=p_id;
$$;
create function private.enqueue_order_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare address text;
begin
 if new.event_type in ('confirmed','shipping','delivered','cancelled') then
  select nullif(trim(email),'') into address from public.orders where id=new.order_id;
  if address is not null then
   insert into public.order_email_outbox(order_id,event_id,email_type,recipient,template_payload)
    values(new.order_id,new.id,new.event_type,address,private.order_notification_payload(new.order_id,new.event_type)) on conflict(event_id) do nothing;
  end if;
 end if;
 return new;
end $$;
create trigger p1_email_outbox after insert on public.order_activity_logs for each row execute function private.enqueue_order_notification();

create function private.admin_order_operations(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders; c public.order_item_packing_checks; line public.order_items; old_shipment public.order_shipments;
 needed text; qty int; kind text; note text; carrier text; tracking text; url text; eta timestamptz; event uuid; job public.order_email_outbox;
begin
 needed:=case when p_action in ('check','discrepancy','resolve','packed') then 'orders.packing.manage'
 when p_action='reopen' then 'orders.packing.reopen' when p_action in ('handover','shipment') then 'orders.shipments.manage'
 when p_action='email_retry' then 'orders.email.retry' when p_action='email_resend' then 'orders.email.resend' end;
 if needed is null then raise exception 'INVALID_ACTION'; end if;
 perform private.require_order_permission(needed);
 perform private.acquire_catalog_lock();
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 perform private.require_order_permission(needed);
 if p_version is null or o.version<>p_version then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_PAYLOAD'; end if;
 if p_action in ('check','discrepancy','resolve','packed','reopen') then
  if o.status<>'packing' then raise exception 'PACKING_NOT_EDITABLE'; end if;
  if p_action='reopen' then
   note:=trim(p_payload->>'reason');
   if o.packed_at is null or note is null or length(note) not between 1 and 1000 then raise exception 'REOPEN_REASON_REQUIRED'; end if;
   update public.orders set packed_at=null,packed_by=null where id=p_id;
   kind:='packing_reopened';
  else
   if o.packed_at is not null then raise exception 'PACKING_LOCKED'; end if;
   if p_action='packed' then
    if not exists(select 1 from public.order_items where order_id=p_id) or exists(
     select 1 from public.order_items i left join public.order_item_packing_checks pc on pc.order_item_id=i.id
     where i.order_id=p_id and (pc.id is null or pc.checked_quantity<>i.quantity or pc.discrepancy_type is not null)) then raise exception 'PACKING_INCOMPLETE'; end if;
    update public.orders set packed_at=clock_timestamp(),packed_by=auth.uid() where id=p_id;
    kind:='packing_completed';
   else
    select * into line from public.order_items where id=(p_payload->>'itemId')::uuid and order_id=p_id;
    if not found then raise exception 'ORDER_NOT_FOUND'; end if;
    select * into c from public.order_item_packing_checks where order_item_id=line.id for update;
    if not found or (p_payload->>'checkVersion')::bigint is distinct from c.version then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
    note:=nullif(trim(p_payload->>'note'),'');
    if p_action='check' then
     if jsonb_typeof(p_payload->'quantity') is distinct from 'number' or (p_payload->>'quantity')::numeric<>trunc((p_payload->>'quantity')::numeric) then raise exception 'PACKING_QUANTITY'; end if;
     qty:=(p_payload->>'quantity')::int;
     if qty is null or qty<0 or qty>line.quantity then raise exception 'PACKING_QUANTITY'; end if;
     if qty=c.checked_quantity then return jsonb_build_object('id',p_id,'version',o.version,'checkVersion',c.version); end if;
     update public.order_item_packing_checks set checked_quantity=qty where id=c.id;
     -- Quantity steps are persisted but only completion boundaries are audited.
     if (qty=line.quantity)<>(c.checked_quantity=line.quantity) then kind:='packing_checked'; end if;
    elsif p_action='discrepancy' then
     if p_payload->>'type' is null or p_payload->>'type' not in ('quantity','component','variant','damaged','other') or note is null or length(note)>1000 then raise exception 'DISCREPANCY_NOTE_REQUIRED'; end if;
     update public.order_item_packing_checks set discrepancy_type=p_payload->>'type',discrepancy_note=note where id=c.id;
     kind:='packing_discrepancy';
    else
     if c.discrepancy_type is null or note is null or length(note)>1000 then raise exception 'DISCREPANCY_NOTE_REQUIRED'; end if;
     update public.order_item_packing_checks set discrepancy_type=null,discrepancy_note=null where id=c.id;
     kind:='packing_resolved';
    end if;
    update public.order_item_packing_checks set version=version+1,checked_by=auth.uid(),checked_at=clock_timestamp(),updated_at=clock_timestamp() where id=c.id;
   end if;
  end if;
 elsif p_action in ('handover','shipment') then
  if p_action='handover' then
   perform private.require_order_permission('orders.ship');
   if o.status<>'packing' or o.packed_at is null then raise exception 'PACKING_INCOMPLETE'; end if;
  elsif o.status<>'shipping' then raise exception 'SHIPMENT_NOT_EDITABLE'; end if;
  kind:=p_payload->>'kind'; carrier:=trim(p_payload->>'carrier'); tracking:=nullif(trim(p_payload->>'tracking'),''); url:=nullif(trim(p_payload->>'url'),'');
  note:=nullif(trim(p_payload->>'note'),''); eta:=nullif(p_payload->>'eta','')::timestamptz;
  if kind is null or kind not in ('carrier','local','pickup') or carrier is null or length(carrier) not between 1 and 100
   or (kind='carrier' and tracking is null) or length(tracking)>160 or length(note)>2000 then raise exception 'SHIPMENT_REQUIRED'; end if;
  if not private.safe_tracking_url(url) or (url is not null and tracking is null) then raise exception 'TRACKING_URL_INVALID'; end if;
  if eta is not null and eta<o.created_at then raise exception 'SHIPMENT_DATE_INVALID'; end if;
  select * into old_shipment from public.order_shipments where order_id=p_id for update;
  if p_action='shipment' and not found then raise exception 'SHIPMENT_REQUIRED'; end if;
  insert into public.order_shipments(order_id,delivery_kind,carrier_name,tracking_number,tracking_url,estimated_delivery_at,internal_note,created_by,updated_by)
   values(p_id,kind,carrier,tracking,url,eta,note,auth.uid(),auth.uid())
   on conflict(order_id) do update set delivery_kind=excluded.delivery_kind,carrier_name=excluded.carrier_name,
    tracking_number=excluded.tracking_number,tracking_url=excluded.tracking_url,estimated_delivery_at=excluded.estimated_delivery_at,
    internal_note=excluded.internal_note,updated_by=auth.uid(),updated_at=clock_timestamp();
  if p_action='handover' then
   return private.admin_mutate_order_p0(p_id,p_version,'ship','{}');
  end if;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
   values(p_id,'shipment_updated','staff',auth.uid(),private.order_actor_name(),jsonb_build_object(
    'previous',jsonb_build_object('carrier',old_shipment.carrier_name,'tracking',old_shipment.tracking_number,'url',old_shipment.tracking_url,'eta',old_shipment.estimated_delivery_at,'kind',old_shipment.delivery_kind,'note',old_shipment.internal_note),
    'current',jsonb_build_object('carrier',carrier,'tracking',tracking,'url',url,'eta',eta,'kind',kind,'note',note)));
 elsif p_action in ('email_retry','email_resend') then
  perform private.require_order_permission('orders.email.read');
  select * into job from public.order_email_outbox where id=(p_payload->>'jobId')::uuid and order_id=p_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if p_action='email_retry' then
   if job.status<>'failed' then raise exception 'EMAIL_NOT_RETRYABLE'; end if;
   if job.first_attempt_at<clock_timestamp()-interval '23 hours' then raise exception 'EMAIL_IDEMPOTENCY_EXPIRED'; end if;
   if (select count(*) from public.order_activity_logs where order_id=p_id and event_type='email_retry' and created_at>clock_timestamp()-interval '1 day')>=5 then raise exception 'EMAIL_RATE_LIMIT'; end if;
   update public.order_email_outbox set status='pending',retry_until_attempt=attempt_count+10,retry_base_attempt_count=attempt_count,next_attempt_at=clock_timestamp(),processing_token=null,processing_started_at=null where id=job.id;
  else
   if job.status<>'sent' or o.status<>job.email_type or p_payload->'confirmed' is distinct from 'true'::jsonb then raise exception 'EMAIL_STATUS_OUTDATED'; end if;
   if exists(select 1 from public.order_email_outbox where order_id=p_id and status in ('pending','processing')) or exists(select 1 from public.order_activity_logs where order_id=p_id and event_type='email_resend' and created_at>clock_timestamp()-interval '15 minutes')
    or (select count(*) from public.order_activity_logs where order_id=p_id and event_type='email_resend' and created_at>clock_timestamp()-interval '1 day')>=3 then raise exception 'EMAIL_RATE_LIMIT'; end if;
   if nullif(trim(o.email),'') is null then raise exception 'EMAIL_NO_RECIPIENT'; end if;
  end if;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
   values(p_id,p_action,'staff',auth.uid(),private.order_actor_name(),jsonb_build_object('jobId',job.id)) returning id into event;
  if p_action='email_resend' then
   insert into public.order_email_outbox(order_id,event_id,email_type,recipient,template_payload)
    values(p_id,event,job.email_type,trim(o.email),private.order_notification_payload(p_id,job.email_type));
  end if;
 end if;
 if kind like 'packing_%' then
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
   values(p_id,kind,'staff',auth.uid(),private.order_actor_name(),jsonb_strip_nulls(jsonb_build_object('itemId',line.id,'quantity',qty,'note',note)));
 end if;
 update public.orders set version=version+1,updated_at=clock_timestamp() where id=p_id;
 return jsonb_build_object('id',p_id,'version',o.version+1,'checkVersion',case when c.id is not null then c.version+1 end);
end $$;

-- Preserve the audited P0 implementation; only shipping receives the new
-- shipment form. Both public paths still enforce the same P0 state machine.
alter function private.admin_mutate_order(uuid,bigint,text,jsonb) rename to admin_mutate_order_p0;
revoke all on function private.admin_mutate_order_p0(uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
create function private.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$ begin
 if p_action='ship' then return private.admin_order_operations(p_id,p_version,'handover',p_payload); end if;
 return private.admin_mutate_order_p0(p_id,p_version,p_action,p_payload);
end $$;
-- Rebind the invoker facade after the private function rename (SQL dependencies
-- can otherwise retain the original function OID).
create or replace function public.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_mutate_order(p_id,p_version,p_action,p_payload); $$;
create function public.admin_order_operations(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_order_operations(p_id,p_version,p_action,p_payload); $$;

create function private.admin_bulk_order_item(p_id uuid,p_version bigint,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$ begin
 if p_action not in ('confirm','pack') or p_action is null then raise exception 'INVALID_ACTION'; end if;
 perform private.require_order_permission('orders.bulk.'||p_action);
 return private.admin_mutate_order(p_id,p_version,p_action,'{}');
end $$;
create function public.admin_bulk_order_item(p_id uuid,p_version bigint,p_action text) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_bulk_order_item(p_id,p_version,p_action); $$;

create function private.admin_order_p1(p_id uuid,p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$ begin
 perform private.require_order_permission('orders.read');
 if p_offset is null or p_offset not between 0 and 100000 then raise exception 'INVALID_FILTER'; end if;
 return jsonb_build_object('packed_at',(select packed_at from public.orders where id=p_id),
 'checks',case when public.has_permission('orders.packing.manage') or public.has_permission('orders.picking.read') then
  (select coalesce(jsonb_agg(jsonb_build_object('order_item_id',c.order_item_id,'checked_quantity',c.checked_quantity,'discrepancy_type',c.discrepancy_type,'discrepancy_note',c.discrepancy_note,'version',c.version) order by c.order_item_id),'[]') from public.order_item_packing_checks c join public.order_items i on i.id=c.order_item_id where i.order_id=p_id) else '[]'::jsonb end,
 'shipment',case when public.has_permission('orders.shipments.read') or public.has_permission('orders.shipments.manage') then
  (select (to_jsonb(s)-'created_by'-'updated_by')||jsonb_build_object('responsible_name',coalesce((select nullif(trim(p.full_name),'') from public.profiles p where p.id=s.created_by),'Nhân viên')) from public.order_shipments s where order_id=p_id) end,
 'emails',case when public.has_permission('orders.email.read') then jsonb_build_object('total',(select count(*) from public.order_email_outbox where order_id=p_id),
  'rows',(select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc,e.id desc),'[]') from
   (select id,email_type,recipient,status,attempt_count,created_at,last_attempt_at,sent_at,last_error_code from public.order_email_outbox where order_id=p_id order by created_at desc,id desc limit 20 offset p_offset) e)) end);
end $$;
create function public.admin_order_p1(p_id uuid,p_offset int default 0) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_p1(p_id,p_offset); $$;

create function private.admin_order_documents(p_ids uuid[],p_kind text) returns jsonb
language plpgsql stable security definer set search_path='' as $$ begin
 perform private.require_order_permission(case when p_kind='picking' then 'orders.picking.read' else 'orders.print' end);
 if p_kind not in ('picking','order','packing') or p_kind is null or cardinality(p_ids) not between 1 and 50 or p_ids is null
  or cardinality(p_ids)<>(select count(distinct id) from unnest(p_ids) id)
  or exists(select 1 from unnest(p_ids) selected(id) left join public.orders o on o.id=selected.id where o.id is null or (p_kind='picking' and o.status not in ('confirmed','packing'))) then raise exception 'DOCUMENT_SELECTION_INVALID'; end if;
 return (select jsonb_agg(jsonb_build_object('id',o.id,'code',o.lookup_code,'createdAt',o.created_at,'name',o.customer_name,'phone',o.phone,'address',o.address,'note',o.note,
  'shippingName',s.name,'total',case when p_kind='order' then o.total end,'subtotal',case when p_kind='order' then o.subtotal end,'shippingFee',case when p_kind='order' then o.shipping_fee end,'discount',case when p_kind='order' then o.discount end,
  'items',(select jsonb_agg(jsonb_build_object('id',i.id,'variantId',i.variant_id,'sku',i.sku_snapshot,'name',i.product_name,'variant',i.variant_name,'quantity',i.quantity,'price',case when p_kind='order' then i.price end) order by i.id) from public.order_items i where i.order_id=o.id)) order by o.created_at,o.id)
  from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id where o.id=any(p_ids));
end $$;
create function public.admin_order_documents(p_ids uuid[],p_kind text) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_documents(p_ids,p_kind); $$;

create function private.admin_order_export(p_ids uuid[],p_filters jsonb,p_search text,p_max_orders int default 5000,p_max_items int default 20000) returns jsonb
language plpgsql security definer set search_path='' as $$
declare chosen uuid[]:=p_ids; part jsonb; filtered jsonb; pii boolean; n int;
begin
 perform private.require_order_permission('orders.export'); pii:=public.has_permission('orders.export.pii');
 if p_max_orders is null or p_max_orders not between 1 and 5000 or p_max_items is null or p_max_items not between 1 and 50000 then raise exception 'EXPORT_LIMIT'; end if;
 if p_ids is null then
  filtered:=p_filters||jsonb_build_object('page',1,'pageSize',100);
  part:=private.admin_order_list(filtered,p_search);
  if (part->>'total')::int>p_max_orders then raise exception 'EXPORT_LIMIT'; end if;
  -- The existing list RPC validates all filters. Select the bounded ID set in
  -- one statement; never page through mutable results or query per order.
  chosen:=array(select o.id from public.orders o where
   (nullif(filtered->>'status','') is null or o.status=filtered->>'status')
   and (nullif(filtered->>'paymentStatus','') is null or o.payment_status=filtered->>'paymentStatus')
   and (nullif(filtered->>'paymentMethod','') is null or o.payment_method=filtered->>'paymentMethod')
   and (nullif(filtered->>'shippingMethod','') is null or o.shipping_method_id=(filtered->>'shippingMethod')::uuid)
   and (nullif(filtered->>'from','') is null or o.created_at>=(filtered->>'from')::date::timestamp at time zone 'Asia/Ho_Chi_Minh')
   and (nullif(filtered->>'to','') is null or o.created_at<((filtered->>'to')::date+1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
   and (nullif(filtered->>'metric','') is null
    or (filtered->>'metric'='created_today' and o.created_at>=date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
      and o.created_at<(date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh')+interval '1 day') at time zone 'Asia/Ho_Chi_Minh')
    or (filtered->>'metric'='delivered_today' and o.delivered_at>=date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
      and o.delivered_at<(date_trunc('day',now() at time zone 'Asia/Ho_Chi_Minh')+interval '1 day') at time zone 'Asia/Ho_Chi_Minh'))
   and (trim(p_search)='' or position(lower(trim(p_search)) in lower(o.lookup_code))>0 or position(lower(trim(p_search)) in lower(o.customer_name))>0
    or position(trim(p_search) in o.phone)>0 or position(lower(trim(p_search)) in lower(coalesce(o.email,'')))>0)
   order by o.created_at desc,o.id desc limit p_max_orders+1);
 end if;
 n:=cardinality(chosen);
 if n is null or n not between 1 and p_max_orders or n<>(select count(distinct id) from unnest(chosen) id)
 or n<>(select count(*) from public.orders where id=any(chosen)) then raise exception 'EXPORT_SELECTION_INVALID'; end if;
 if (select count(*) from public.order_items where order_id=any(chosen))>p_max_items then raise exception 'EXPORT_LIMIT'; end if;
 insert into public.order_export_logs(actor_id,scope,order_count) values(auth.uid(),case when p_ids is null then 'filtered' else 'selected' end,n);
 return jsonb_build_object('pii',pii,'orders',(
  select jsonb_agg(jsonb_build_object('code',o.lookup_code,'createdAt',o.created_at,'name',o.customer_name,'phone',o.phone,
  'email',case when pii then o.email end,'address',case when pii then o.address end,'subtotal',o.subtotal,'shippingFee',o.shipping_fee,'discount',o.discount,'total',o.total,
  'paymentMethod',o.payment_method,'paymentStatus',o.payment_status,'status',o.status,'shippingName',s.name,'carrier',sh.carrier_name,'tracking',sh.tracking_number,'deliveredAt',o.delivered_at,
  'items',(select jsonb_agg(jsonb_build_object('sku',i.sku_snapshot,'name',i.product_name,'variant',i.variant_name,'quantity',i.quantity,'price',i.price) order by i.id) from public.order_items i where i.order_id=o.id)) order by o.created_at desc,o.id)
  from public.orders o left join public.shipping_methods s on s.id=o.shipping_method_id left join public.order_shipments sh on sh.order_id=o.id where o.id=any(chosen)));
end $$;
create function public.admin_order_export(p_ids uuid[],p_filters jsonb,p_search text,p_max_orders int default 5000,p_max_items int default 20000) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_order_export(p_ids,p_filters,p_search,p_max_orders,p_max_items); $$;

-- Extend only the already-authorized customer DTO. No public shipment grants.
alter function private.authorized_order_details(uuid) rename to authorized_order_details_p0;
create function private.authorized_order_details(p_order uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.authorized_order_details_p0(p_order)||jsonb_build_object('shipment',(
  select jsonb_build_object('carrier',s.carrier_name,'trackingNumber',s.tracking_number,'trackingUrl',s.tracking_url,'estimatedDeliveryAt',s.estimated_delivery_at)
  from public.order_shipments s where s.order_id=p_order));
$$;

create function private.claim_order_email_jobs(p_limit int,p_max_attempts int) returns jsonb
language plpgsql security definer set search_path='' as $$ declare result jsonb; begin
 if p_limit is null or p_limit not between 1 and 10 or p_max_attempts is null or p_max_attempts not between 1 and 10 then raise exception 'INVALID_LIMIT'; end if;
 -- One minute scheduler, ten minute lease, retries within provider's 24h key
 -- retention. Expired ambiguous sends require operator reconciliation.
 update public.order_email_outbox set status='failed',last_error_code='idempotency_expired',processing_token=null,processing_started_at=null
  where status in ('pending','processing') and first_attempt_at<clock_timestamp()-interval '23 hours';
 update public.order_email_outbox set status='failed',last_error_code='attempts_exhausted',processing_token=null,processing_started_at=null
  where ((status='processing' and processing_started_at<clock_timestamp()-interval '10 minutes') or status='pending') and attempt_count>=least(retry_until_attempt,retry_base_attempt_count+p_max_attempts);
 with due as (
  select id from public.order_email_outbox where ((status='pending' and next_attempt_at<=clock_timestamp()) or
   (status='processing' and processing_started_at<clock_timestamp()-interval '10 minutes'))
   and attempt_count<least(retry_until_attempt,retry_base_attempt_count+p_max_attempts) order by next_attempt_at,id for update skip locked limit p_limit
 ), claimed as (
  update public.order_email_outbox j set status='processing',attempt_count=attempt_count+1,first_attempt_at=coalesce(first_attempt_at,clock_timestamp()),last_attempt_at=clock_timestamp(),processing_started_at=clock_timestamp(),processing_token=gen_random_uuid()
  from due where j.id=due.id returning j.id,j.email_type,j.recipient,j.template_payload,j.processing_token,j.attempt_count
 ) select coalesce(jsonb_agg(to_jsonb(claimed)),'[]') into result from claimed;
 return result;
end $$;
create function private.complete_order_email_job(p_id uuid,p_token uuid,p_provider_id text,p_error text,p_retryable boolean,p_max_attempts int) returns boolean
language plpgsql security definer set search_path='' as $$
declare j public.order_email_outbox;
begin
 select * into j from public.order_email_outbox where id=p_id for update;
 if not found or j.status<>'processing' or p_token is null or j.processing_token<>p_token then return false; end if;
 if p_max_attempts is null or p_max_attempts not between 1 and 10 or length(p_provider_id)>200 or (p_provider_id is null and (p_error is null or p_error !~ '^[a-z0-9_]{1,80}$')) then raise exception 'INVALID_PAYLOAD'; end if;
 update public.order_email_outbox set status=case when p_provider_id is not null then 'sent'
  when p_retryable and attempt_count<least(retry_until_attempt,retry_base_attempt_count+p_max_attempts) then 'pending' else 'failed' end,
  provider_message_id=p_provider_id,last_error_code=case when p_provider_id is null then p_error end,
  sent_at=case when p_provider_id is not null then clock_timestamp() end,
  next_attempt_at=clock_timestamp()+make_interval(secs=>least(3600,60*power(2,least(j.attempt_count-1,6)))::int),processing_token=null,processing_started_at=null where id=p_id;
 return true;
end $$;
create function public.claim_order_email_jobs(p_limit int default 3,p_max_attempts int default 5) returns jsonb
language sql security invoker set search_path='' as $$ select private.claim_order_email_jobs(p_limit,p_max_attempts); $$;
create function public.complete_order_email_job(p_id uuid,p_token uuid,p_provider_id text,p_error text,p_retryable boolean,p_max_attempts int default 5) returns boolean
language sql security invoker set search_path='' as $$ select private.complete_order_email_job(p_id,p_token,p_provider_id,p_error,p_retryable,p_max_attempts); $$;
create function private.prune_order_email_jobs() returns int
language plpgsql security definer set search_path='' as $$ declare n int; begin
 -- Preserve audit events. Remove at most 500 terminal payloads per run after 90d.
 delete from public.order_email_outbox where id in (select id from public.order_email_outbox where status in ('sent','failed') and created_at<clock_timestamp()-interval '90 days' order by created_at limit 500);
 get diagnostics n=row_count; return n;
end $$;
create function public.prune_order_email_jobs() returns int
language sql security invoker set search_path='' as $$ select private.prune_order_email_jobs(); $$;

create function private.prepare_order_email_job(p_id uuid,p_token uuid,p_content jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j public.order_email_outbox;
begin
 select * into j from public.order_email_outbox where id=p_id for update;
 if not found or j.status<>'processing' or p_token is null or j.processing_token<>p_token then return null; end if;
 if j.template_payload ? 'rendered' then return j.template_payload->'rendered'; end if;
 if jsonb_typeof(p_content) is distinct from 'object' or length(p_content::text)>500000
  or jsonb_typeof(p_content->'subject') is distinct from 'string' or jsonb_typeof(p_content->'html') is distinct from 'string'
  or jsonb_typeof(p_content->'text') is distinct from 'string' then raise exception 'INVALID_PAYLOAD'; end if;
 update public.order_email_outbox set template_payload=template_payload||jsonb_build_object('rendered',p_content) where id=p_id;
 return p_content;
end $$;
create function public.prepare_order_email_job(p_id uuid,p_token uuid,p_content jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.prepare_order_email_job(p_id,p_token,p_content); $$;
revoke all on function private.prepare_order_email_job(uuid,uuid,jsonb),public.prepare_order_email_job(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.prepare_order_email_job(uuid,uuid,jsonb),public.prepare_order_email_job(uuid,uuid,jsonb) to service_role;

-- Restrict every new helper, including renamed P0 functions. Existing P0
-- grants are retained; only the named invoker facade helpers are added.
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where
 (n.nspname='private' and p.proname in ('safe_tracking_url','p1_order_guard','p1_order_milestones','order_notification_payload','enqueue_order_notification',
 'admin_order_operations','admin_mutate_order','admin_mutate_order_p0','admin_bulk_order_item','admin_order_p1','admin_order_documents','admin_order_export',
 'authorized_order_details','authorized_order_details_p0','claim_order_email_jobs','complete_order_email_job','prune_order_email_jobs')) or
 (n.nspname='public' and p.proname in ('admin_order_operations','admin_bulk_order_item','admin_order_p1','admin_order_documents','admin_order_export','claim_order_email_jobs','complete_order_email_job','prune_order_email_jobs')) loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
 end loop;
end $$;
grant execute on function private.admin_order_operations(uuid,bigint,text,jsonb),public.admin_order_operations(uuid,bigint,text,jsonb),
 private.admin_mutate_order(uuid,bigint,text,jsonb),private.admin_bulk_order_item(uuid,bigint,text),public.admin_bulk_order_item(uuid,bigint,text),
 private.admin_order_p1(uuid,int),public.admin_order_p1(uuid,int),private.admin_order_documents(uuid[],text),public.admin_order_documents(uuid[],text),
 private.admin_order_export(uuid[],jsonb,text,int,int),public.admin_order_export(uuid[],jsonb,text,int,int) to authenticated;
grant execute on function private.claim_order_email_jobs(int,int),public.claim_order_email_jobs(int,int),
 private.complete_order_email_job(uuid,uuid,text,text,boolean,int),public.complete_order_email_job(uuid,uuid,text,text,boolean,int),
 private.prune_order_email_jobs(),public.prune_order_email_jobs() to service_role;
grant usage on schema private to service_role;
notify pgrst,'reload schema';
commit;
