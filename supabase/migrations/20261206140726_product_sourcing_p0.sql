begin;

-- Sourcing is independent of orders, stock and payments. Browser table writes
-- are closed; narrowly scoped RPCs own all lifecycle changes.
insert into public.permissions(name,description) values
 ('sourcing.read','Xem yêu cầu tìm linh kiện'),('sourcing.assign','Phân công tìm linh kiện'),
 ('sourcing.manage','Phụ trách tìm linh kiện'),('sourcing.status.update','Cập nhật tiến độ tìm linh kiện'),
 ('sourcing.notes.read','Đọc ghi chú tìm linh kiện'),('sourcing.notes.manage','Thêm ghi chú tìm linh kiện'),
 ('sourcing.images.read','Xem ảnh tham khảo riêng tư') on conflict(name) do nothing;
insert into public.role_permissions(role_id,permission_id)
 select r.id,p.id from public.roles r cross join public.permissions p
 where r.name='admin' and p.name like 'sourcing.%' on conflict do nothing;
-- No other role mapping or existing user assignment is changed.

create table public.sourcing_upload_intents (
 id uuid primary key default gen_random_uuid(), idempotency_key uuid not null,
 session_hash text not null check(session_hash ~ '^[a-f0-9]{64}$'),
 user_id uuid references auth.users(id) on delete set null,
 payload jsonb not null check(jsonb_typeof(payload)='object'), payload_hash text not null,
 expires_at timestamptz not null default (now()+interval '24 hours'),
 request_id uuid, cleanup_started_at timestamptz, created_at timestamptz not null default now(),
 unique(session_hash,idempotency_key)
);
create index sourcing_intent_expiry_idx on public.sourcing_upload_intents(expires_at) where request_id is null;
create table public.sourcing_requests (
 id uuid primary key default gen_random_uuid(), request_code text not null unique default ('TK-'||upper(encode(extensions.gen_random_bytes(6),'hex'))),
 user_id uuid references auth.users(id) on delete set null, session_hash text not null,
 product_name text not null default '' check(length(product_name)<=160),
 description text not null default '' check(length(description)<=2000),
 reference_url text not null default '' check(reference_url='' or (length(reference_url)<=2048 and reference_url ~ '^https?://[^[:space:]]+$')),
 quantity int not null check(quantity between 1 and 1000000), estimated_budget numeric(12,0) check(estimated_budget between 0 and 999999999999),
 additional_requirements text not null default '' check(length(additional_requirements)<=1000),
 customer_name text not null check(length(trim(customer_name)) between 1 and 120),
 customer_phone text not null check(customer_phone ~ '^0[35789][0-9]{8}$'), customer_email text not null default '' check(length(customer_email)<=254),
 source text not null check(source in ('search_empty','navigation','homepage_hero','direct')), search_query text not null default '' check(length(search_query)<=160),
 status text not null default 'new' check(status in ('new','reviewing','sourcing','quoted','accepted','unavailable','cancelled','closed')),
 assigned_to uuid references auth.users(id) on delete set null,
 version bigint not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), closed_at timestamptz
);
alter table public.sourcing_upload_intents add foreign key(request_id) references public.sourcing_requests(id) on delete restrict;
create index sourcing_user_date_idx on public.sourcing_requests(user_id,created_at desc,id desc);
create index sourcing_status_date_idx on public.sourcing_requests(status,created_at desc,id desc);
create index sourcing_assigned_date_idx on public.sourcing_requests(assigned_to,created_at desc,id desc);
create index sourcing_created_idx on public.sourcing_requests(created_at desc,id desc);
create index sourcing_source_date_idx on public.sourcing_requests(source,created_at desc);
create table public.sourcing_request_images (
 id uuid primary key, intent_id uuid not null references public.sourcing_upload_intents(id) on delete cascade,
 request_id uuid references public.sourcing_requests(id) on delete restrict,
 storage_path text not null unique, original_filename text not null check(length(original_filename)<=180),
 mime_type text not null check(mime_type='image/webp'), file_size int not null check(file_size between 1 and 5242880),
 original_size int not null check(original_size between 1 and 5242880), width int not null check(width between 1 and 4000), height int not null check(height between 1 and 4000),
 sort_order int not null default 0, created_at timestamptz not null default now()
);
create index sourcing_images_request_idx on public.sourcing_request_images(request_id,sort_order);
create index sourcing_images_intent_idx on public.sourcing_request_images(intent_id);
create table public.sourcing_request_notes (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.sourcing_requests(id) on delete restrict,
 author_id uuid references auth.users(id) on delete set null, author_name text not null,
 content text not null check(length(trim(content)) between 1 and 2000), created_at timestamptz not null default now()
);
create index sourcing_notes_request_idx on public.sourcing_request_notes(request_id,created_at desc,id desc);
create table public.sourcing_request_activity (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.sourcing_requests(id) on delete restrict,
 actor_id uuid references auth.users(id) on delete set null, actor_type text not null check(actor_type in ('guest','customer','staff','system')),
 actor_name text not null, event_type text not null check(event_type in ('submitted','assigned','status_changed','consultation','note_added')),
 previous_status text, new_status text, metadata jsonb not null default '{}'::jsonb,
 operation_id uuid, fingerprint text, created_at timestamptz not null default clock_timestamp(), unique(request_id,operation_id)
);
create index sourcing_activity_request_idx on public.sourcing_request_activity(request_id,created_at desc,id desc);
-- Integration event is PII-free and deduplicated atomically. There is no existing
-- Notification Center; the authorized new-status aggregate is the P0 indicator.
create table public.sourcing_notification_events (
 request_id uuid primary key references public.sourcing_requests(id) on delete cascade,
 event_type text not null default 'sourcing_request_created' check(event_type='sourcing_request_created'),
 title text not null default 'Yêu cầu tìm linh kiện mới', description text not null, href text not null, created_at timestamptz not null default now()
);

do $$ declare t text; begin
 foreach t in array array['sourcing_upload_intents','sourcing_requests','sourcing_request_images','sourcing_request_notes','sourcing_request_activity','sourcing_notification_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
  execute format('create policy sourcing_no_insert on public.%I as restrictive for insert to anon,authenticated with check(false)',t);
  execute format('create policy sourcing_no_update on public.%I as restrictive for update to anon,authenticated using(false) with check(false)',t);
  execute format('create policy sourcing_no_delete on public.%I as restrictive for delete to anon,authenticated using(false)',t);
 end loop;
end $$;
create policy sourcing_owner_read on public.sourcing_requests for select to authenticated using(user_id=(select auth.uid()));
-- No SELECT grants: public DTO functions also prevent disclosure of internal
-- assignments, receipt hashes, operation fingerprints or audit metadata.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('sourcing-request-images','sourcing-request-images',false,5242880,array['image/webp']) on conflict(id) do nothing;
-- Deny browser access even if a generic product-media policy is broadened later.
create policy sourcing_storage_fence on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'sourcing-request-images') with check(bucket_id<>'sourcing-request-images');

create function private.sourcing_eligible(p_user uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user
 and coalesce((to_jsonb(u)->>'banned_until')::timestamptz,'-infinity'::timestamptz)<=now())
 and (select count(distinct p.name)=3 from public.user_roles ur join public.role_permissions rp on rp.role_id=ur.role_id join public.permissions p on p.id=rp.permission_id
 where ur.user_id=p_user and p.name in ('admin.access','sourcing.read','sourcing.manage'));
$$;
create function private.require_sourcing_permission(p_permission text) returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.has_permission('admin.access') or not public.has_permission('sourcing.read') or not public.has_permission(p_permission)
 or not exists(select 1 from auth.users u where u.id=auth.uid() and coalesce((to_jsonb(u)->>'banned_until')::timestamptz,'-infinity'::timestamptz)<=now()) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
end $$;
create function private.sourcing_staff() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',coalesce(nullif(p.full_name,''),'Nhân viên')) order by p.full_name,u.id),'[]')
 from auth.users u left join public.profiles p on p.id=u.id where private.sourcing_eligible(u.id);
$$;
create function private.sourcing_request_json(r public.sourcing_requests) returns jsonb language sql stable set search_path='' as $$
 select (to_jsonb(r)-array['session_hash','user_id','assigned_to'])||jsonb_build_object('images',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'width',i.width,'height',i.height,'original_filename',i.original_filename) order by i.sort_order,i.id) from public.sourcing_request_images i where i.request_id=r.id),'[]'));
$$;

-- Privileged transport functions accept only server-verified identity/session.
-- All are SECURITY INVOKER, and EXECUTE is service_role-only below.
create function public.begin_sourcing_submission(p_key uuid,p_session text,p_user uuid default null,p_payload jsonb default '{}'::jsonb,p_hash text default '') returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.sourcing_upload_intents;
begin
 if p_session !~ '^[a-f0-9]{64}$' or p_hash !~ '^[a-f0-9]{64}$' or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_INPUT'; end if;
 insert into public.sourcing_upload_intents(idempotency_key,session_hash,user_id,payload,payload_hash) values(p_key,p_session,p_user,p_payload,p_hash) on conflict(session_hash,idempotency_key) do nothing;
 select * into strict i from public.sourcing_upload_intents where session_hash=p_session and idempotency_key=p_key for update;
 if i.user_id is distinct from p_user then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if i.request_id is not null then
  if i.payload_hash<>p_hash then raise exception 'IDEMPOTENCY_CHANGED'; end if;
  return jsonb_build_object('id',i.id,'requestId',i.request_id,'hash',i.payload_hash);
 end if;
 if i.expires_at<now() or i.cleanup_started_at is not null then raise exception 'INTENT_EXPIRED'; end if;
 update public.sourcing_upload_intents set payload=p_payload,payload_hash=p_hash where id=i.id;
 return jsonb_build_object('id',i.id,'requestId',null,'hash',p_hash);
end $$;
create function public.sourcing_upload_context(p_intent uuid,p_session text,p_user uuid default null) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.sourcing_upload_intents where id=p_intent and session_hash=p_session and user_id is not distinct from p_user and expires_at>now() and request_id is null and cleanup_started_at is null);
$$;
create function public.stage_sourcing_image(p_intent uuid,p_session text,p_user uuid default null,p_image uuid default null,p_meta jsonb default '{}'::jsonb,p_max_bytes int default 20971520) returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.sourcing_upload_intents; existing public.sourcing_request_images; n int; bytes bigint;
begin
 select * into i from public.sourcing_upload_intents where id=p_intent and session_hash=p_session and user_id is not distinct from p_user for update;
 if not found or i.request_id is not null or i.expires_at<now() or i.cleanup_started_at is not null then raise exception 'INTENT_EXPIRED'; end if;
 select * into existing from public.sourcing_request_images where id=p_image and intent_id=i.id;
 if found then return jsonb_build_object('id',existing.id,'path',existing.storage_path); end if;
 select count(*),coalesce(sum(original_size),0) into n,bytes from public.sourcing_request_images where intent_id=i.id;
 if n>=5 or bytes+(p_meta->>'original_size')::int>least(greatest(p_max_bytes,1),26214400) then raise exception 'UPLOAD_LIMIT'; end if;
 if p_meta->>'storage_path' not like i.id::text||'/%' or p_meta->>'storage_path' !~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.webp$' then raise exception 'INVALID_IMAGE'; end if;
 insert into public.sourcing_request_images(id,intent_id,storage_path,original_filename,mime_type,file_size,original_size,width,height)
 values(p_image,i.id,p_meta->>'storage_path',p_meta->>'original_filename','image/webp',(p_meta->>'file_size')::int,(p_meta->>'original_size')::int,(p_meta->>'width')::int,(p_meta->>'height')::int);
 return jsonb_build_object('id',p_image,'path',p_meta->>'storage_path');
end $$;
create function public.remove_staged_sourcing_image(p_intent uuid,p_session text,p_user uuid default null,p_image uuid default null) returns text language plpgsql security invoker set search_path='' as $$
declare path text;
begin
 perform 1 from public.sourcing_upload_intents where id=p_intent and session_hash=p_session and user_id is not distinct from p_user and request_id is null and cleanup_started_at is null and expires_at>now() for update;
 if not found then raise exception 'INTENT_EXPIRED'; end if;
 delete from public.sourcing_request_images where id=p_image and intent_id=p_intent and request_id is null returning storage_path into path;
 return path;
end $$;
create function public.finalize_sourcing_submission(p_intent uuid,p_session text,p_user uuid default null,p_hash text default '',p_images uuid[] default '{}'::uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare i public.sourcing_upload_intents; r public.sourcing_requests; d jsonb; n int;
begin
 select * into i from public.sourcing_upload_intents where id=p_intent and session_hash=p_session and user_id is not distinct from p_user for update;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if i.payload_hash<>p_hash then raise exception 'IDEMPOTENCY_CHANGED'; end if;
 if i.request_id is not null then return i.request_id; end if;
 if i.expires_at<now() or i.cleanup_started_at is not null then raise exception 'INTENT_EXPIRED'; end if;
 if p_images is null or cardinality(p_images)>5 or cardinality(p_images)<>(select count(distinct x) from unnest(p_images) x) then raise exception 'INVALID_IMAGE'; end if;
 select count(*) into n from public.sourcing_request_images where id=any(p_images) and intent_id=i.id and request_id is null;
 if n<>cardinality(p_images) then raise exception 'INVALID_IMAGE'; end if;
 d:=i.payload;
 if coalesce(trim(d->>'product_name'),'')='' and coalesce(trim(d->>'description'),'')='' and coalesce(trim(d->>'reference_url'),'')='' and n=0 then raise exception 'IDENTIFICATION_REQUIRED'; end if;
 insert into public.sourcing_requests(user_id,session_hash,product_name,description,reference_url,quantity,estimated_budget,additional_requirements,customer_name,customer_phone,customer_email,source,search_query)
 values(i.user_id,i.session_hash,d->>'product_name',d->>'description',d->>'reference_url',(d->>'quantity')::int,(d->>'estimated_budget')::numeric,d->>'additional_requirements',d->>'customer_name',d->>'customer_phone',d->>'customer_email',d->>'source',d->>'search_query') returning * into r;
 update public.sourcing_request_images set request_id=r.id,sort_order=array_position(p_images,id)-1 where intent_id=i.id and id=any(p_images);
 update public.sourcing_upload_intents set request_id=r.id where id=i.id;
 insert into public.sourcing_request_activity(request_id,actor_id,actor_type,actor_name,event_type,new_status) values(r.id,p_user,case when p_user is null then 'guest' else 'customer' end,'Khách hàng','submitted','new');
 insert into public.sourcing_notification_events(request_id,description,href) values(r.id,'Yêu cầu '||r.request_code||' đang chờ tiếp nhận.','/admin/sourcing/'||r.id);
 return r.id;
end $$;
create function public.customer_sourcing_detail(p_id uuid,p_user uuid default null,p_session text default '') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare r public.sourcing_requests;
begin
 select * into r from public.sourcing_requests where id=p_id and ((user_id is not null and user_id=p_user) or (user_id is null and session_hash=p_session));
 if not found then return null; end if;
 return jsonb_build_object('request',private.sourcing_request_json(r),'activity',coalesce((select jsonb_agg(jsonb_build_object('id',id,'event_type',event_type,'previous_status',previous_status,'new_status',new_status,'created_at',created_at) order by created_at desc,id desc) from (select * from public.sourcing_request_activity where request_id=r.id and event_type in ('submitted','status_changed') order by created_at desc,id desc limit 100) a),'[]'),'historyTotal',(select count(*) from public.sourcing_request_activity where request_id=r.id and event_type in ('submitted','status_changed')));
end $$;
create function public.customer_sourcing_image(p_id uuid,p_user uuid default null,p_session text default '') returns text language sql stable security invoker set search_path='' as $$
 select i.storage_path from public.sourcing_request_images i join public.sourcing_requests r on r.id=i.request_id where i.id=p_id and ((r.user_id is not null and r.user_id=p_user) or (r.user_id is null and r.session_hash=p_session));
$$;

create function private.customer_sourcing_list(p_page int) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_page not between 1 and 100000 then raise exception 'INVALID_FILTER'; end if;
 return jsonb_build_object('requests',coalesce((select jsonb_agg(private.sourcing_request_json(r) order by r.created_at desc,r.id desc) from (select * from public.sourcing_requests where user_id=auth.uid() order by created_at desc,id desc limit 20 offset (p_page-1)*20) r),'[]'),'total',(select count(*) from public.sourcing_requests where user_id=auth.uid()));
end $$;
create function public.customer_sourcing_list(p_page int default 1) returns jsonb language sql stable security invoker set search_path='' as $$select private.customer_sourcing_list(p_page)$$;
create function private.admin_sourcing_list(p_filters jsonb,p_search text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare page_no int:=coalesce((p_filters->>'page')::int,1); sort_key text:=coalesce(p_filters->>'sort','newest'); st text:=nullif(p_filters->>'status',''); ass text:=nullif(p_filters->>'assigned',''); src text:=nullif(p_filters->>'source',''); start_day date:=nullif(p_filters->>'from','')::date; end_day date:=nullif(p_filters->>'to','')::date; result jsonb;
begin
 perform private.require_sourcing_permission('sourcing.read');
 if page_no not between 1 and 100000 or p_search is null or length(p_search)>160 or sort_key not in ('newest','oldest') or jsonb_typeof(p_filters) is distinct from 'object'
 or (st is not null and st not in ('new','reviewing','sourcing','quoted','accepted','unavailable','cancelled','closed')) or (src is not null and src not in ('search_empty','navigation','homepage_hero','direct')) or start_day>end_day then raise exception 'INVALID_FILTER'; end if;
 if ass is not null and ass<>'unassigned' then perform ass::uuid; end if;
 with matching as materialized (
 select r.* from public.sourcing_requests r where (st is null or r.status=st) and (src is null or r.source=src)
 and (ass is null or (ass='unassigned' and r.assigned_to is null) or r.assigned_to::text=ass)
 and (start_day is null or r.created_at>=start_day::timestamp at time zone 'Asia/Ho_Chi_Minh') and (end_day is null or r.created_at<(end_day+1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
 and (trim(p_search)='' or position(lower(trim(p_search)) in lower(r.request_code||' '||r.product_name||' '||r.description||' '||r.customer_name||' '||r.customer_phone))>0)
 ), paged as (select * from matching order by case when sort_key='newest' then created_at end desc,case when sort_key='oldest' then created_at end asc,id desc limit 20 offset (page_no-1)*20)
 select jsonb_build_object('requests',coalesce((select jsonb_agg(private.sourcing_request_json(r)||jsonb_build_object('assigned_to',r.assigned_to,'assigned_name',(select full_name from public.profiles where id=r.assigned_to)) order by case when sort_key='newest' then r.created_at end desc,case when sort_key='oldest' then r.created_at end asc,r.id desc) from paged r),'[]'),'total',(select count(*) from matching),'stats',(select jsonb_build_object('new',count(*) filter(where status='new'),'processing',count(*) filter(where status in ('reviewing','sourcing')),'quoted',count(*) filter(where status='quoted'),'accepted',count(*) filter(where status='accepted')) from public.sourcing_requests),'staff',private.sourcing_staff()) into result;
 return result;
end $$;
create function public.admin_sourcing_list(p_filters jsonb,p_search text default '') returns jsonb language sql stable security invoker set search_path='' as $$select private.admin_sourcing_list(p_filters,p_search)$$;
create function private.admin_sourcing_detail(p_id uuid,p_offset int) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.sourcing_requests; caps jsonb;
begin
 perform private.require_sourcing_permission('sourcing.read');
 if p_offset not between 0 and 100000 then raise exception 'INVALID_FILTER'; end if;
 select * into r from public.sourcing_requests where id=p_id; if not found then return null; end if;
 select jsonb_object_agg(p.name,public.has_permission(p.name)) into caps from public.permissions p where name like 'sourcing.%';
 return jsonb_build_object('request',private.sourcing_request_json(r)||jsonb_build_object('assigned_to',r.assigned_to,'assigned_name',(select full_name from public.profiles where id=r.assigned_to)),
 'capabilities',caps,'staff',case when public.has_permission('sourcing.assign') then private.sourcing_staff() else '[]'::jsonb end,
 'notes',case when public.has_permission('sourcing.notes.read') then coalesce((select jsonb_agg(to_jsonb(n)-'request_id'-'author_id' order by created_at desc,id desc) from (select * from public.sourcing_request_notes where request_id=p_id order by created_at desc,id desc limit 30 offset p_offset) n),'[]') else '[]'::jsonb end,
 'notesTotal',case when public.has_permission('sourcing.notes.read') then (select count(*) from public.sourcing_request_notes where request_id=p_id) else 0 end,
 'activity',coalesce((select jsonb_agg(to_jsonb(a)-array['request_id','actor_id','fingerprint','operation_id'] order by created_at desc,id desc) from (select * from public.sourcing_request_activity where request_id=p_id and (event_type<>'note_added' or public.has_permission('sourcing.notes.read')) order by created_at desc,id desc limit 30 offset p_offset) a),'[]'),
 'historyTotal',(select count(*) from public.sourcing_request_activity where request_id=p_id and (event_type<>'note_added' or public.has_permission('sourcing.notes.read'))));
end $$;
create function public.admin_sourcing_detail(p_id uuid,p_offset int default 0) returns jsonb language sql stable security invoker set search_path='' as $$select private.admin_sourcing_detail(p_id,p_offset)$$;
create function private.admin_sourcing_image(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
 perform private.require_sourcing_permission('sourcing.images.read');
 return (select storage_path from public.sourcing_request_images where id=p_id and request_id is not null);
end $$;
create function public.admin_sourcing_image(p_id uuid) returns text language sql stable security invoker set search_path='' as $$select private.admin_sourcing_image(p_id)$$;
create function private.sourcing_new_count() returns bigint language plpgsql stable security definer set search_path='' as $$
begin perform private.require_sourcing_permission('sourcing.read'); return (select count(*) from public.sourcing_requests where status='new'); end $$;
create function public.sourcing_new_count() returns bigint language sql stable security invoker set search_path='' as $$select private.sourcing_new_count()$$;

create function private.admin_mutate_sourcing(p_id uuid,p_version bigint,p_action text,p_payload jsonb,p_operation uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.sourcing_requests; target text; ass uuid; event text; note text:=trim(coalesce(p_payload->>'note','')); reason text:=trim(coalesce(p_payload->>'reason','')); actor_name text; previous public.sourcing_request_activity;
 fingerprint text:=encode(extensions.digest(p_action||p_payload::text,'sha256'),'hex');
begin
 perform private.require_sourcing_permission(case p_action when 'assign' then 'sourcing.assign' when 'note' then 'sourcing.notes.manage' when 'consultation' then 'sourcing.manage' else 'sourcing.status.update' end);
 if p_operation is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_INPUT'; end if;
 select * into r from public.sourcing_requests where id=p_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 select * into previous from public.sourcing_request_activity where request_id=p_id and operation_id=p_operation;
 if found then
  if previous.actor_id is distinct from auth.uid() or previous.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CHANGED'; end if;
  return jsonb_build_object('id',r.id,'version',r.version);
 end if;
 if r.version<>p_version then raise exception 'CONFLICT'; end if;
 if length(note)>2000 or length(reason)>1000 then raise exception 'INVALID_NOTE'; end if;
 if note<>'' and not public.has_permission('sourcing.notes.manage') then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select coalesce(nullif(full_name,''),'Nhân viên') into actor_name from public.profiles where id=auth.uid(); actor_name:=coalesce(actor_name,'Nhân viên');
 if p_action='assign' then
  ass:=nullif(p_payload->>'assigned_to','')::uuid;
  if ass is not null and not private.sourcing_eligible(ass) then raise exception 'INVALID_STAFF'; end if;
  if r.assigned_to is not distinct from ass then raise exception 'UNCHANGED'; end if;
  update public.sourcing_requests set assigned_to=ass where id=p_id; event:='assigned';
 elsif p_action='status' then
  target:=p_payload->>'status';
  if not coalesce(case r.status when 'new' then target=any(array['reviewing','cancelled']) when 'reviewing' then target=any(array['sourcing','unavailable','cancelled']) when 'sourcing' then target=any(array['quoted','unavailable','cancelled']) when 'quoted' then target=any(array['accepted','sourcing','cancelled']) when 'accepted' then target=any(array['closed','sourcing','cancelled']) else false end,false) then raise exception 'INVALID_TRANSITION'; end if;
  if (target in ('cancelled','unavailable') or (target='sourcing' and r.status in ('quoted','accepted'))) and length(reason)<5 then raise exception 'REASON_REQUIRED'; end if;
  if target in ('cancelled','unavailable','closed') and (p_payload->>'confirmed') is distinct from 'true' then raise exception 'CONFIRMATION_REQUIRED'; end if;
  update public.sourcing_requests set status=target,closed_at=case when target in ('closed','cancelled','unavailable') then now() else null end where id=p_id; event:='status_changed';
 elsif p_action='note' then
  if length(note)<1 then raise exception 'INVALID_NOTE'; end if; event:='note_added';
 elsif p_action='consultation' then
  if length(reason)<5 then raise exception 'REASON_REQUIRED'; end if; event:='consultation';
 else raise exception 'INVALID_ACTION'; end if;
 if note<>'' then insert into public.sourcing_request_notes(request_id,author_id,author_name,content) values(p_id,auth.uid(),actor_name,note); end if;
 update public.sourcing_requests set version=version+1,updated_at=now() where id=p_id;
 insert into public.sourcing_request_activity(request_id,actor_id,actor_type,actor_name,event_type,previous_status,new_status,metadata,operation_id,fingerprint)
 values(p_id,auth.uid(),'staff',actor_name,event,case when event='status_changed' then r.status end,target,jsonb_build_object('reason',nullif(reason,''),'previous_assignee',case when event='assigned' then r.assigned_to end,'assigned_to',ass),p_operation,fingerprint);
 return jsonb_build_object('id',r.id,'version',r.version+1);
end $$;
create function public.admin_mutate_sourcing(p_id uuid,p_version bigint,p_action text,p_payload jsonb,p_operation uuid) returns jsonb language sql security invoker set search_path='' as $$select private.admin_mutate_sourcing(p_id,p_version,p_action,p_payload,p_operation)$$;

-- Lock and mark expired intents before Storage cleanup. Finalization/uploads use
-- the same row lock, so the worker can never remove a finalized attachment.
create function public.claim_sourcing_cleanup() returns setof uuid language sql security invoker set search_path='' as $$
 update public.sourcing_upload_intents set cleanup_started_at=now() where id in
 (select id from public.sourcing_upload_intents where request_id is null and expires_at<now() and (cleanup_started_at is null or cleanup_started_at<now()-interval '1 hour') order by expires_at limit 100 for update skip locked) returning id;
$$;
-- Explicit function grants, including helpers used inside authorized RPCs.
revoke all on function private.sourcing_eligible(uuid),private.sourcing_staff(),private.sourcing_request_json(public.sourcing_requests),private.require_sourcing_permission(text) from public,anon,authenticated,service_role;
grant execute on function private.sourcing_request_json(public.sourcing_requests) to service_role;
do $$ declare signature text; begin
 foreach signature in array array['begin_sourcing_submission(uuid,text,uuid,jsonb,text)','sourcing_upload_context(uuid,text,uuid)','stage_sourcing_image(uuid,text,uuid,uuid,jsonb,integer)','remove_staged_sourcing_image(uuid,text,uuid,uuid)','finalize_sourcing_submission(uuid,text,uuid,text,uuid[])','customer_sourcing_detail(uuid,uuid,text)','customer_sourcing_image(uuid,uuid,text)','claim_sourcing_cleanup()'] loop
  execute 'revoke all on function public.'||signature||' from public,anon,authenticated,service_role'; execute 'grant execute on function public.'||signature||' to service_role';
 end loop;
 foreach signature in array array['customer_sourcing_list(integer)','admin_sourcing_list(jsonb,text)','admin_sourcing_detail(uuid,integer)','admin_sourcing_image(uuid)','sourcing_new_count()','admin_mutate_sourcing(uuid,bigint,text,jsonb,uuid)'] loop
  execute 'revoke all on function public.'||signature||' from public,anon,authenticated,service_role'; execute 'grant execute on function public.'||signature||' to authenticated';
  execute 'revoke all on function private.'||signature||' from public,anon,authenticated,service_role'; execute 'grant execute on function private.'||signature||' to authenticated';
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
