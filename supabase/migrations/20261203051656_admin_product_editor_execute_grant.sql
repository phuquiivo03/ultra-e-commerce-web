begin;

-- The public authenticated wrapper calls this security-definer helper. The
-- helper validates auth.uid() and live product permissions before any write.
-- Keep execution scoped to authenticated users; anon and service_role remain
-- unable to call it directly.
grant execute on function private.admin_save_product(uuid, timestamptz, jsonb, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
commit;
