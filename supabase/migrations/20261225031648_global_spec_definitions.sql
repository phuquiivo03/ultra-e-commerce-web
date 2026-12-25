alter table public.spec_definitions alter column category_id drop not null;

create unique index spec_definitions_global_key_idx
  on public.spec_definitions (key) where category_id is null;

alter policy spec_visible on public.spec_definitions
  using (category_id is null or public.category_is_visible(category_id));
alter policy spec_visibility_fence on public.spec_definitions
  using (category_id is null or public.category_is_visible(category_id));

create or replace function private.effective_spec_definitions(p_category uuid)
returns table(key text,label text,data_type text,unit text,group_name text,is_filterable boolean,is_highlighted boolean)
language sql stable security definer set search_path = '' as $$
  with recursive ancestors as (
    select c.id, c.parent_id, 0 depth from public.categories c where c.id = p_category
    union all
    select c.id, c.parent_id, a.depth + 1 from public.categories c join ancestors a on c.id = a.parent_id
  )
  select distinct on (d.key) d.key, d.label, d.data_type, d.unit, d.group_name, d.is_filterable, d.is_highlighted
  from public.spec_definitions d left join ancestors a on d.category_id = a.id
  where a.id is not null or d.category_id is null
  order by d.key, a.depth nulls last;
$$;

create or replace function private.validate_required_specs(p_category uuid, p_specs jsonb)
returns void language plpgsql stable security definer set search_path = '' as $$
declare definition record;
begin
  for definition in
    with recursive ancestors as (
      select c.id, c.parent_id, 0 depth from public.categories c where c.id = p_category
      union all
      select c.id, c.parent_id, a.depth + 1 from public.categories c join ancestors a on c.id = a.parent_id
    )
    select distinct on (d.key) d.key, d.is_required
    from public.spec_definitions d left join ancestors a on d.category_id = a.id
    where a.id is not null or d.category_id is null
    order by d.key, a.depth nulls last
  loop
    if definition.is_required and (p_specs->definition.key is null or jsonb_typeof(p_specs->definition.key) = 'null') then
      raise exception 'REQUIRED_SPEC_MISSING: %', definition.key using errcode = '23514';
    end if;
  end loop;
end;
$$;
