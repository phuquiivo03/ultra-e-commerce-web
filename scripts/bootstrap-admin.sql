-- Manual operator SQL only. Never install this as a public function or API.
-- First set the target on the SAME connection (UUID or email):
--   select set_config('machmo.bootstrap_admin', 'YOUR_GOOGLE_EMAIL', false);
-- Then run this file. See docs/rbac.md for SQL Editor and psql commands.
begin;
do $$
declare
  target text := nullif(btrim(current_setting('machmo.bootstrap_admin', true)), '');
  target_id uuid;
  admin_id uuid;
begin
  if target is null then
    raise exception 'BOOTSTRAP_TARGET_REQUIRED: set machmo.bootstrap_admin to an existing Auth UUID or email';
  end if;
  if target ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into target_id from auth.users where id = target::uuid;
  else
    if (select count(*) from auth.users where lower(email) = lower(target)) > 1 then
      raise exception 'BOOTSTRAP_EMAIL_AMBIGUOUS: use the Auth UUID';
    end if;
    select id into target_id from auth.users where lower(email) = lower(target);
  end if;
  if target_id is null then
    raise exception 'BOOTSTRAP_USER_NOT_FOUND: sign in with Google first and verify the target project';
  end if;
  select id into admin_id from public.roles where name = 'admin';
  if admin_id is null then
    raise exception 'BOOTSTRAP_ADMIN_ROLE_NOT_FOUND: apply the RBAC migration first';
  end if;
  insert into public.user_roles(user_id, role_id, assigned_by)
    values (target_id, admin_id, null)
    on conflict (user_id, role_id) do nothing;
  perform set_config('machmo.bootstrap_admin_resolved', target_id::text, true);
end $$;

select ur.user_id, u.email, r.name as assigned_role, ur.assigned_at, ur.assigned_by
from public.user_roles ur
join public.roles r on r.id = ur.role_id
join auth.users u on u.id = ur.user_id
where ur.user_id = current_setting('machmo.bootstrap_admin_resolved')::uuid
  and r.name = 'admin';
commit;
