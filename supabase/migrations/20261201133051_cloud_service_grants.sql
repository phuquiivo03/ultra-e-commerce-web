-- Cloud projects no longer necessarily grant new tables to service_role.
-- Grant only the direct table operations used by the existing trusted server
-- and asset uploader. No direct inventory/order write privileges are added.
begin;

grant usage on schema public to service_role;
grant select on public.products, public.product_variants, public.product_images
  to service_role;
grant update(status) on public.products to service_role;
grant insert(id, product_id, variant_id, url, alt_text, image_type)
  on public.product_images to service_role;

notify pgrst, 'reload schema';
commit;
