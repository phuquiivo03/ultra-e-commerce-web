begin;
-- Preserve fresh active-identity checks even for direct authenticated RPC calls.
create or replace function private.sourcing_eligible(p_user uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user
 and coalesce((to_jsonb(u)->>'banned_until')::timestamptz,'-infinity'::timestamptz)<=now() and (to_jsonb(u)->>'deleted_at') is null)
 and (select count(distinct p.name)=3 from public.user_roles ur join public.role_permissions rp on rp.role_id=ur.role_id join public.permissions p on p.id=rp.permission_id
 where ur.user_id=p_user and p.name in ('admin.access','sourcing.read','sourcing.manage'));
$$;
create or replace function private.require_sourcing_permission(p_permission text) returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.has_permission('admin.access') or not public.has_permission('sourcing.read') or not public.has_permission(p_permission)
 or not exists(select 1 from auth.users u where u.id=auth.uid() and coalesce((to_jsonb(u)->>'banned_until')::timestamptz,'-infinity'::timestamptz)<=now() and (to_jsonb(u)->>'deleted_at') is null) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
end $$;
create or replace function private.customer_sourcing_list(p_page int) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and (to_jsonb(u)->>'deleted_at') is null and coalesce((to_jsonb(u)->>'banned_until')::timestamptz,'-infinity'::timestamptz)<=now()) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_page not between 1 and 100000 then raise exception 'INVALID_FILTER'; end if;
 return jsonb_build_object('requests',coalesce((select jsonb_agg(private.sourcing_request_json(r) order by r.created_at desc,r.id desc) from (select * from public.sourcing_requests where user_id=auth.uid() order by created_at desc,id desc limit 20 offset (p_page-1)*20) r),'[]'),'total',(select count(*) from public.sourcing_requests where user_id=auth.uid()));
end $$;
create index sourcing_intent_user_idx on public.sourcing_upload_intents(user_id) where user_id is not null;
create index sourcing_intent_request_idx on public.sourcing_upload_intents(request_id) where request_id is not null;
create index sourcing_note_author_idx on public.sourcing_request_notes(author_id) where author_id is not null;
create index sourcing_activity_actor_idx on public.sourcing_request_activity(actor_id) where actor_id is not null;
notify pgrst,'reload schema';
commit;
