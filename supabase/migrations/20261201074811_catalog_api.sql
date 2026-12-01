begin;
-- Public read API uses invoker privileges: every nested relation remains subject to RLS.
create function public.catalog_search(p_category text default null,p_filters jsonb default '{}',p_query text default '',p_sort text default 'relevance',p_page int default 1,p_page_size int default 12)
returns jsonb language plpgsql stable security invoker set search_path='public','extensions' as $$
declare result jsonb;
begin
 if p_page not between 1 and 1000 or p_page_size not between 1 and 48 or length(p_query)>160
 or p_sort not in ('relevance','newest','popular','price_asc','price_desc','name_asc')
 or jsonb_typeof(p_filters)<>'object' then raise exception 'INVALID_CATALOG_QUERY'; end if;
 with candidates as materialized (
 select p.id,p.name,p.sku,p.mpn,p.created_at,p.sold_count,p.is_genuine,p.specs,b.name brand_name,
 v.id variant_id,v.sku variant_sku,v.mpn variant_mpn,v.price,v.stock,p.specs||v.specs effective_specs
 from public.products p join public.product_variants v on v.product_id=p.id and v.is_active
 left join public.brands b on b.id=p.brand_id
 where (p_category is null or p.category_id in(select public.category_descendant_ids((select id from public.categories where slug=p_category))))
 ), matched_variants as (
 select c.*,case when lower(p_query) in(lower(c.sku),lower(c.mpn),lower(c.variant_sku),lower(c.variant_mpn)) then 0 else 1 end exact_rank,
 greatest(public.similarity(c.name,p_query),public.similarity(c.sku,p_query),coalesce(public.similarity(c.variant_sku,p_query),0)) relevance
 from candidates c where
 (p_query='' or lower(p_query) in(lower(c.sku),lower(c.mpn),lower(c.variant_sku),lower(c.variant_mpn))
 or c.name operator(public.%) p_query or c.sku operator(public.%) p_query or c.variant_sku operator(public.%) p_query
 or strpos(lower(c.name),lower(p_query))>0)
 and (not coalesce((p_filters->>'inStock')::boolean,false) or c.stock>0)
 and (nullif(p_filters->>'minPrice','') is null or c.price>=(p_filters->>'minPrice')::numeric)
 and (nullif(p_filters->>'maxPrice','') is null or c.price<=(p_filters->>'maxPrice')::numeric)
 and (jsonb_array_length(coalesce(p_filters->'ranges','[]'))=0 or exists(
 select 1 from jsonb_array_elements(p_filters->'ranges') r where c.price>=(r->>'min')::numeric and (r->>'max' is null or c.price<(r->>'max')::numeric)))
 -- AND across keys, OR within a key, all conditions on THIS active variant.
 and not exists(select 1 from jsonb_each(coalesce(p_filters->'selected','{}')) f where
 not exists(select 1 from jsonb_array_elements_text(f.value) x where
 case when f.key='brand' then c.brand_name=x
 when f.key='origin' then case when c.is_genuine then 'original' when c.is_genuine=false then 'compatible' else 'unverified' end=x
 else (c.effective_specs->f.key=to_jsonb(x) or c.effective_specs->f.key @> to_jsonb(array[x]) or c.effective_specs->>f.key=x) end))
 ), matched as (
 select id,name,created_at,sold_count,min(price) match_price,min(exact_rank) exact_rank,max(relevance) relevance
 from matched_variants group by id,name,created_at,sold_count
 ), paged as (
 select id from matched order by
 case when p_sort='relevance' then exact_rank end asc,
 case when p_sort='relevance' and p_query<>'' then relevance end desc,
 case when p_sort='newest' then created_at end desc,
 case when p_sort='popular' then sold_count end desc,
 case when p_sort='price_asc' then match_price end asc,
 case when p_sort='price_desc' then match_price end desc,
 case when p_sort='name_asc' then name end asc,id
 limit p_page_size offset (p_page-1)*p_page_size
 ), facet_values as (
 select c.id,e.key,x.value from candidates c cross join lateral jsonb_each(c.effective_specs) e
 cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value)='array' then e.value else jsonb_build_array(e.value) end) x
 union all select id,'brand',brand_name from candidates where brand_name is not null
 union all select id,'origin',case when is_genuine then 'original' when is_genuine=false then 'compatible' else 'unverified' end from candidates
 ), counts as(select key,value,count(distinct id) n from facet_values group by key,value), facets as(
 select key,jsonb_object_agg(value,n) values from counts group by key)
 select jsonb_build_object('ids',coalesce((select jsonb_agg(id) from paged),'[]'),
 'total',(select count(*) from matched),'facets',coalesce((select jsonb_object_agg(key,values) from facets),'{}')) into result;
 return result;
end $$;
revoke all on function public.catalog_search(text,jsonb,text,text,int,int) from public;
grant execute on function public.catalog_search(text,jsonb,text,text,int,int) to anon,authenticated,service_role;
commit;
