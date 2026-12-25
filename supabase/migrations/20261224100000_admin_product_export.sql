begin;

insert into public.permissions(name, description)
values ('products.export', 'Export catalog pricing and inventory to Google Sheets');

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r cross join public.permissions p
where r.name = 'admin' and p.name = 'products.export';

create function private.admin_product_export() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rows jsonb;
begin
  if not public.has_permission('admin.access')
    or not public.has_permission('products.export') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_data order by product_name, product_id, variant_sku), '[]'::jsonb)
  into rows
  from (
    select p.name as product_name, p.id as product_id, v.sku as variant_sku,
      jsonb_build_array(
        p.name, c.name, v.name, v.sku,
        round(v.price * (100 - p.discount_percent) / 100), v.stock,
        case v.is_active when true then 'Hoạt động' when false then 'Đã tắt' end
      ) as row_data
    from public.products p
    left join public.categories c on c.id = p.category_id
    left join public.product_variants v on v.product_id = p.id
    order by p.name, p.id, v.sku
    limit 10001
  ) export_rows;

  -- shortcut: one export is capped at 10,000 rows, split into batches if the catalog outgrows it.
  if jsonb_array_length(rows) > 10000 then
    raise exception 'PRODUCT_EXPORT_LIMIT' using errcode = '22023';
  end if;
  return rows;
end;
$$;

create function public.admin_product_export() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.admin_product_export();
$$;

revoke all on function private.admin_product_export(), public.admin_product_export()
  from public, anon, authenticated, service_role;
grant execute on function private.admin_product_export(), public.admin_product_export()
  to authenticated;

commit;
