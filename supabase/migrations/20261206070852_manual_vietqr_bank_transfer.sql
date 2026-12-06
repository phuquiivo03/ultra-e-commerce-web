begin;

-- Existing records keep their method and verification data. Only new transfers
-- receive a destination snapshot and a short reference; lookup codes stay intact.
alter table public.orders
 add column payment_reference text unique check (payment_reference ~ '^[A-Z0-9]{22}$'),
 add column payment_bank_snapshot jsonb check (payment_bank_snapshot is null or jsonb_typeof(payment_bank_snapshot)='object'),
 add column payment_reported_at timestamptz;
create index orders_reported_payment_idx on public.orders(payment_reported_at,created_at desc)
 where payment_method='bank_transfer' and payment_status='pending' and status='new' and payment_reported_at is not null;
alter table public.order_payment_confirmations add column transaction_at timestamptz;
-- Retain the legacy receiving scope; new confirmations use the actual BIN/account.
do $$ declare c record; begin
 for c in select conname from pg_constraint where conrelid='public.order_payment_confirmations'::regclass and contype='c'
 and pg_get_constraintdef(oid) like '%store_bank_transfer%' loop
 execute format('alter table public.order_payment_confirmations drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.order_payment_confirmations add constraint payment_receiving_scope_valid check (
 (payment_method='bank_transfer' and transaction_reference is not null and length(transaction_reference) between 1 and 160
 and (receiving_account_scope='store_bank_transfer' or receiving_account_scope ~ '^[0-9]{6}:[0-9]{6,19}$'))
 or (payment_method='cod' and transaction_reference is null and receiving_account_scope is null));
alter table public.order_activity_logs drop constraint order_activity_logs_event_type_check;
alter table public.order_activity_logs add constraint order_activity_logs_event_type_check check (event_type in
 ('created','confirmed','packing','shipping','delivered','cancelled','payment_confirmed','note_added','payment_reported',
 'packing_checked','packing_discrepancy','packing_resolved','packing_completed','packing_reopened','shipment_updated','email_retry','email_resend'));

-- Keep the secure pricing/idempotency/inventory implementation as the only core.
alter function public.create_order(jsonb,uuid,text,text,boolean) set schema private;
alter function private.create_order(jsonb,uuid,text,text,boolean) rename to create_order_before_vietqr;
revoke all on function private.create_order_before_vietqr(jsonb,uuid,text,text,boolean) from public,anon,authenticated,service_role;
create function public.create_order(p_request jsonb,p_actor_user uuid,p_guest_session_hash text,p_guest_proof_hash text,
 p_allow_test boolean default false,p_payment_config jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; existing boolean; reference text; scope_key text;
begin
 perform private.acquire_catalog_lock();
 scope_key:=case when p_actor_user is not null then 'user:'||p_actor_user::text else 'guest:'||p_guest_session_hash end;
 existing:=exists(select 1 from private.checkout_requests where scope=scope_key and idempotency_key=(p_request->>'idempotencyKey')::uuid);
 if p_request->>'paymentMethod'='bank_transfer' and not existing then
  if p_payment_config is null or jsonb_typeof(p_payment_config)<>'object'
   or coalesce(p_payment_config->>'bankBin','') !~ '^[0-9]{6}$'
   or length(trim(coalesce(p_payment_config->>'bankName',''))) not between 2 and 80
   or coalesce(p_payment_config->>'accountNumber','') !~ '^[0-9]{6,19}$'
   or coalesce(p_payment_config->>'accountName','') !~ '^[A-Z][A-Z0-9 ]{4,49}$'
   or coalesce(p_payment_config->>'zaloUrl','') !~ '^https://zalo[.]me/[A-Za-z0-9_-]{3,100}$'
   or (select count(*) from jsonb_object_keys(p_payment_config))<>5
  then raise exception 'PAYMENT_CONFIGURATION_REQUIRED'; end if;
 end if;
 -- Unsupported online/VNPay requests are rejected by the core whitelist too.
 result:=private.create_order_before_vietqr(p_request,p_actor_user,p_guest_session_hash,p_guest_proof_hash,p_allow_test);
 if p_request->>'paymentMethod'='bank_transfer' and not existing then
  if (result->>'total')::numeric<=0 then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
  reference:='MM'||upper(encode(extensions.gen_random_bytes(10),'hex'));
  update public.orders set payment_reference=reference,payment_bank_snapshot=p_payment_config where id=(result->>'id')::uuid;
 end if;
 return result;
end $$;
revoke all on function public.create_order(jsonb,uuid,text,text,boolean,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_order(jsonb,uuid,text,text,boolean,jsonb) to service_role;

-- Safe DTO extension occurs after the existing ownership/session/proof check.
alter function private.authorized_order_details(uuid) rename to authorized_order_details_before_vietqr;
create function private.authorized_order_details(p_order uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.authorized_order_details_before_vietqr(o.id)||jsonb_build_object(
 'paymentReference',o.payment_reference,'paymentBank',o.payment_bank_snapshot,'paymentReportedAt',o.payment_reported_at,
 'paymentVerifiedAt',(select confirmed_at from public.order_payment_confirmations where order_id=o.id))
 from public.orders o where o.id=p_order;
$$;
create or replace function public.get_order(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.authorized_order_details(private.authorized_order(p_code,p_actor_user,p_session_hash,p_proof_hash));
$$;
create function public.report_bank_transfer(p_code text,p_actor_user uuid,p_session_hash text,p_proof_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare oid uuid; o public.orders;
begin
 perform private.acquire_catalog_lock();
 oid:=private.authorized_order(p_code,p_actor_user,p_session_hash,p_proof_hash);
 if oid is null then raise exception 'ORDER_NOT_FOUND'; end if;
 select * into o from public.orders where id=oid for update;
 if o.payment_method<>'bank_transfer' or o.status<>'new' or o.payment_status<>'pending' then raise exception 'ORDER_NOT_PAYABLE'; end if;
 if o.payment_reported_at is null then
  update public.orders set payment_reported_at=clock_timestamp(),updated_at=clock_timestamp(),version=version+1 where id=oid;
  insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot)
   values(oid,'payment_reported',case when p_actor_user is null then 'guest' else 'customer' end,p_actor_user,'Khách hàng');
 end if;
 return private.authorized_order_details(oid);
end $$;
revoke all on function private.authorized_order_details_before_vietqr(uuid),private.authorized_order_details(uuid),
 public.report_bank_transfer(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.report_bank_transfer(text,uuid,text,text) to service_role;

-- One transaction, one stock deduction (at creation), and one existing confirmed
-- activity event/outbox job. All other P0/P1 operations keep their current core.
alter function private.admin_mutate_order(uuid,bigint,text,jsonb) rename to admin_mutate_order_before_vietqr;
revoke all on function private.admin_mutate_order_before_vietqr(uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
create function private.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders; receipt public.order_payment_confirmations; amount numeric; reference text; note text; scope_key text; transacted timestamptz; record_id uuid;
begin
 if p_action not in ('confirm_bank_transfer','payment') then
  if p_action='cancel' then
   perform private.require_order_permission('orders.cancel');
   perform private.acquire_catalog_lock();
   select * into o from public.orders where id=p_id for update;
   if o.payment_reported_at is not null and p_payload->'fundsChecked' is distinct from 'true'::jsonb then raise exception 'REPORTED_PAYMENT_REVIEW_REQUIRED'; end if;
  end if;
  return private.admin_mutate_order_before_vietqr(p_id,p_version,p_action,p_payload);
 end if;
 perform private.require_order_permission('orders.payment.manage');
 perform private.acquire_catalog_lock();
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND'; end if;
 if p_action='payment' and (o.payment_method<>'bank_transfer' or o.status<>'new' or o.payment_bank_snapshot is null) then
  if o.payment_method='bank_transfer' and o.payment_status<>'paid' and o.status<>'cancelled' and exists(select 1 from public.order_payment_confirmations
   where transaction_reference=upper(regexp_replace(trim(p_payload->>'reference'),'[[:space:]]','','g')))
  then raise exception 'duplicate key: PAYMENT_REFERENCE_DUPLICATE' using errcode='23505'; end if;
  return private.admin_mutate_order_before_vietqr(p_id,p_version,p_action,p_payload);
 end if;
 perform private.require_order_permission('orders.confirm');
 if o.payment_method<>'bank_transfer' then raise exception 'UNSUPPORTED_PAYMENT_METHOD'; end if;
 if jsonb_typeof(p_payload->'amount') is distinct from 'number' then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
 amount:=(p_payload->>'amount')::numeric;
 if amount<>o.total or amount<>trunc(amount) then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
 reference:=upper(regexp_replace(trim(p_payload->>'reference'),'[[:space:]]','','g'));
 if reference is null or length(reference) not between 1 and 160 or reference !~ '^[A-Z0-9._/-]+$' then raise exception 'PAYMENT_REFERENCE_REQUIRED'; end if;
 if p_payload->'verified' is distinct from 'true'::jsonb then raise exception 'PAYMENT_VERIFICATION_REQUIRED'; end if;
 select * into receipt from public.order_payment_confirmations where order_id=p_id;
 if o.payment_status='paid' and o.status='confirmed' and receipt.transaction_reference=reference and receipt.amount=amount then
  return jsonb_build_object('id',p_id,'version',o.version);
 end if;
 if o.status<>'new' or o.payment_status<>'pending' then raise exception 'ORDER_NOT_PAYABLE'; end if;
 if p_version is null or p_version<>o.version then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
 if o.inventory_status<>'deducted' or not exists(select 1 from public.order_items where order_id=p_id)
 or exists(select 1 from public.order_items where order_id=p_id and variant_id is null)
 then raise exception 'LEGACY_INVENTORY_REQUIRES_MANUAL_RECONCILIATION'; end if;
 note:=nullif(trim(p_payload->>'note'),'');
 if length(note)>2000 then raise exception 'INVALID_NOTE'; end if;
 transacted:=nullif(p_payload->>'transactionAt','')::timestamptz;
 if transacted>clock_timestamp()+interval '5 minutes' or transacted<o.created_at then raise exception 'PAYMENT_TRANSACTION_TIME_INVALID'; end if;
 scope_key:=coalesce((o.payment_bank_snapshot->>'bankBin')||':'||(o.payment_bank_snapshot->>'accountNumber'),'store_bank_transfer');
 -- Legacy scope covers the original account; prevent cross-era double use too.
 if exists(select 1 from public.order_payment_confirmations where transaction_reference=reference
 and (receiving_account_scope=scope_key or receiving_account_scope='store_bank_transfer' or scope_key='store_bank_transfer'))
 then raise exception 'PAYMENT_REFERENCE_DUPLICATE' using errcode='23505'; end if;
 insert into public.order_payment_confirmations(order_id,payment_method,amount,transaction_reference,receiving_account_scope,
 confirmed_by,actor_name_snapshot,verification_note,transaction_at)
 values(p_id,'bank_transfer',amount,reference,scope_key,auth.uid(),private.order_actor_name(),note,transacted) returning id into record_id;
 update public.orders set payment_status='paid',status='confirmed',confirmed_at=clock_timestamp(),updated_at=clock_timestamp(),version=version+1 where id=p_id;
 insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,metadata)
 values(p_id,'payment_confirmed','staff',auth.uid(),private.order_actor_name(),jsonb_build_object('paymentId',record_id,'amount',amount,'method','bank_transfer'));
 insert into public.order_activity_logs(order_id,event_type,actor_type,actor_id,actor_name_snapshot,previous_status,new_status)
 values(p_id,'confirmed','staff',auth.uid(),private.order_actor_name(),'new','confirmed');
 return jsonb_build_object('id',p_id,'version',o.version+1);
end $$;
create or replace function public.admin_mutate_order(p_id uuid,p_version bigint,p_action text,p_payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_mutate_order(p_id,p_version,p_action,p_payload); $$;

-- Extend existing list/filter/export queries without a second search system.
do $$ declare definition text; begin
 select pg_get_functiondef('private.admin_order_list(jsonb,text)'::regprocedure) into definition;
 if position('o.inventory_status' in definition)=0 or position('(pay is null' in definition)=0 then raise exception 'ORDER_LIST_DEFINITION_DRIFT'; end if;
 definition:=replace(definition,'o.version,o.inventory_status','o.version,o.inventory_status,o.payment_reference,o.payment_reported_at,o.payment_bank_snapshot');
 definition:=replace(definition,'(pay is null',
 '(coalesce(p_filters->>''paymentReported'','''')<>''yes'' or (o.payment_method=''bank_transfer'' and o.payment_status=''pending'' and o.status=''new'' and o.payment_reported_at is not null)) and (coalesce(p_filters->>''paymentReview'','''')<>''due'' or
 (coalesce((p_filters->>''reviewHours'')::int,0) between 1 and 8760 and o.payment_method=''bank_transfer'' and o.payment_status=''pending'' and o.status=''new''
 and o.created_at<=clock_timestamp()-make_interval(hours=>(p_filters->>''reviewHours'')::int))) and (pay is null');
 definition:=replace(definition,'or position(lower(trim(p_search)) in lower(o.customer_name))>0',
 'or position(lower(trim(p_search)) in lower(coalesce(o.payment_reference,'''')))>0 or position(lower(trim(p_search)) in lower(o.customer_name))>0');
 execute definition;
 select pg_get_functiondef('private.admin_order_export(uuid[],jsonb,text,int,int)'::regprocedure) into definition;
 definition:=replace(definition,'and (nullif(filtered->>''paymentStatus''',
 'and (coalesce(filtered->>''paymentReported'','''')<>''yes'' or (o.payment_method=''bank_transfer'' and o.payment_status=''pending'' and o.status=''new'' and o.payment_reported_at is not null)) and (coalesce(filtered->>''paymentReview'','''')<>''due'' or
 (coalesce((filtered->>''reviewHours'')::int,0) between 1 and 8760 and o.payment_method=''bank_transfer'' and o.payment_status=''pending'' and o.status=''new''
 and o.created_at<=clock_timestamp()-make_interval(hours=>(filtered->>''reviewHours'')::int))) and (nullif(filtered->>''paymentStatus''');
 definition:=replace(definition,'or position(lower(trim(p_search)) in lower(o.customer_name))>0',
 'or position(lower(trim(p_search)) in lower(coalesce(o.payment_reference,'''')))>0 or position(lower(trim(p_search)) in lower(o.customer_name))>0');
 execute definition;
end $$;
alter function private.admin_order_detail(uuid) rename to admin_order_detail_before_vietqr;
create function private.admin_order_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$ begin
 perform private.require_order_permission('orders.read');
 return private.admin_order_detail_before_vietqr(p_id)||
 (select jsonb_build_object('payment_reference',payment_reference,'payment_reported_at',payment_reported_at,'payment_bank_snapshot',payment_bank_snapshot) from public.orders where id=p_id);
end $$;
create or replace function public.admin_order_detail(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.admin_order_detail(p_id); $$;
revoke all on function private.admin_order_detail_before_vietqr(uuid),private.admin_order_detail(uuid),private.admin_mutate_order(uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.admin_order_detail(uuid),private.admin_mutate_order(uuid,bigint,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
