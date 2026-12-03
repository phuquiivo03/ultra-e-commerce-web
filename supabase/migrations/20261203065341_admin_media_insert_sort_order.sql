begin;

-- The admin media API assigns the next position while linking an uploaded
-- object to its product. Keep this column grant explicit for cloud projects
-- where service_role privileges are not inherited from the initial schema.
grant insert (product_id, url, alt_text, image_type, sort_order)
  on public.product_images to service_role;

notify pgrst, 'reload schema';
commit;
