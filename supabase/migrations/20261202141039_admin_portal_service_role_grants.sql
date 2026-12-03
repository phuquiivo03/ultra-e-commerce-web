begin;

-- The server checks admin permissions before using service_role for these
-- requests. Grant the reads and narrowly scoped reference-data writes that the
-- admin pages and APIs perform directly.

grant usage on schema public to service_role;

grant select on public.categories, public.brands, public.spec_definitions,
  public.price_tiers to service_role;

grant insert (parent_id, slug, name, description, sort_order, is_active)
  on public.categories to service_role;
grant update (parent_id, slug, name, description, sort_order, is_active)
  on public.categories to service_role;

grant insert (slug, name, website_url)
  on public.brands to service_role;
grant update (slug, name, website_url)
  on public.brands to service_role;

grant insert (category_id, key, label, data_type, unit, group_name, sort_order,
  is_filterable, is_highlighted, is_required, allowed_values)
  on public.spec_definitions to service_role;
grant update (category_id, key, label, data_type, unit, group_name, sort_order,
  is_filterable, is_highlighted, is_required, allowed_values)
  on public.spec_definitions to service_role;

notify pgrst, 'reload schema';
commit;
