begin;
alter function public.set_updated_at() set search_path='';
alter extension pg_trgm set schema extensions;
-- Keep existing operator-class indexes; moving the extension preserves their OIDs.
do $$ declare definition text; begin
 select pg_get_functiondef('public.catalog_search(text,jsonb,text,text,integer,integer)'::regprocedure) into definition;
 definition:=replace(replace(definition,'public.similarity','extensions.similarity'),'operator(public.%)','operator(extensions.%)');
 execute definition;
 -- Reparenting a category can change inherited definitions. Validate at commit after the final tree exists.
 select pg_get_functiondef('private.validate_catalog_change()'::regprocedure) into definition;
 definition:=replace(definition,'if tg_table_name=''categories'' then return null; end if;','');
 execute definition;
end $$;
create constraint trigger category_specs_valid_at_commit after insert or update or delete on public.categories
 deferrable initially deferred for each row execute function private.validate_catalog_change();
grant usage on schema extensions to anon,authenticated,service_role;
create index rate_limits_expiry_idx on private.rate_limits(window_start);
-- Cleanup is bounded and piggybacks on trusted rate-limit calls; no extra infrastructure.
create or replace function public.consume_rate_limit(p_bucket text,p_limit int,p_seconds int) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if length(p_bucket)>200 or p_limit not between 1 and 1000 or p_seconds not between 1 and 86400 then raise exception 'INVALID_LIMIT'; end if;
 if random()<0.02 then
 delete from private.rate_limits where bucket in(select bucket from private.rate_limits where window_start<clock_timestamp()-interval '2 days' order by window_start limit 100);
 end if;
 insert into private.rate_limits(bucket,window_start,attempts) values(p_bucket,clock_timestamp(),1)
 on conflict(bucket) do update set
 attempts=case when private.rate_limits.window_start<clock_timestamp()-make_interval(secs=>p_seconds) then 1 else least(private.rate_limits.attempts+1,1000000) end,
 window_start=case when private.rate_limits.window_start<clock_timestamp()-make_interval(secs=>p_seconds) then clock_timestamp() else private.rate_limits.window_start end
 returning attempts into n;
 return n<=p_limit;
end $$;
revoke all on function public.consume_rate_limit(text,int,int) from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text,int,int) to service_role;
drop index if exists public.orders_user_fk_idx;
commit;
