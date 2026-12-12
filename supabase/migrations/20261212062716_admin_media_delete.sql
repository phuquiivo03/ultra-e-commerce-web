begin;

-- Only the trusted media API uses this role, after checking media.manage.
grant delete on public.product_images to service_role;

notify pgrst, 'reload schema';
commit;
