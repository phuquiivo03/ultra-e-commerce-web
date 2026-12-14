-- VOLT Store V2: additive migration AFTER original supabase-schema.sql.
-- Run on local/staging first. Existing inconsistent data must be reconciled, not deleted.
begin;
-- Refuse conflicts rather than cleaning up customer/catalog data.
do $$ begin
 if current_setting('server_version_num')::int < 150000 then raise exception 'POSTGRES_15_REQUIRED'; end if;
 if exists(select 1 from public.product_variants where is_default group by product_id having count(*)>1)
 then raise exception 'RECONCILE_DUPLICATE_DEFAULT_VARIANTS'; end if;
 if exists(select 1 from public.products where jsonb_typeof(specs)<>'object' or warranty_months<0)
 then raise exception 'RECONCILE_LEGACY_PRODUCT_SPECS_OR_WARRANTY'; end if;
 if exists(select 1 from public.product_variants where compare_at_price<price)
 then raise exception 'RECONCILE_COMPARE_AT_PRICES'; end if;
 if exists(with recursive walk as (
 select id,parent_id,array[id] path,false cycle from public.categories
 union all select c.id,c.parent_id,w.path||c.id,c.id=any(w.path)
 from public.categories c join walk w on c.id=w.parent_id where not w.cycle
 ) select 1 from walk where cycle) then raise exception 'RECONCILE_CATEGORY_CYCLES'; end if;
end $$;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
-- A real MVCC write serializes catalog changes, including repeatable-read transactions.
-- All catalog writers acquire this row BEFORE touching product/variant rows.
create table private.catalog_mutex(id boolean primary key default true check(id), revision bigint not null default 0);
alter table private.catalog_mutex enable row level security;
insert into private.catalog_mutex(id) values(true);
create function private.acquire_catalog_lock() returns void language sql security definer set search_path='' as $$
 update private.catalog_mutex set revision=revision+1 where id;
$$;
create function private.serialize_catalog_write() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.acquire_catalog_lock(); return null; end $$;
do $$ declare t text; begin
 foreach t in array array['categories','products','product_variants','price_tiers','spec_definitions','reviews','order_items','orders'] loop
 execute format('create trigger catalog_write_lock before insert or update or delete on public.%I for each statement execute function private.serialize_catalog_write()',t);
 end loop;
end $$;

alter table public.products add column mpn text, add column selling_unit text not null default 'cái', add column package_contents jsonb not null default '[]', add column technical_warnings jsonb not null default '[]', alter column status set default 'draft', alter column is_genuine drop default, alter column is_genuine drop not null, add constraint products_warranty_valid check(warranty_months>=0), add constraint products_json_valid check(jsonb_typeof(specs)='object' and jsonb_typeof(package_contents)='array' and jsonb_typeof(technical_warnings)='array'), add constraint products_unit_valid check(length(trim(selling_unit))>0);
alter table public.product_variants add column attributes jsonb not null default '{}', add column specs jsonb not null default '{}', add column mpn text, add column min_order_qty int not null default 1, add column quantity_step int not null default 1, add column is_active boolean not null default true, add constraint variant_qty_valid check(min_order_qty>0 and quantity_step>0), add constraint variant_json_valid check(jsonb_typeof(attributes)='object' and jsonb_typeof(specs)='object'), add constraint variant_compare_valid check(compare_at_price is null or compare_at_price>=price), add constraint variant_product_pair unique(product_id,id);
create unique index variant_one_default on public.product_variants(product_id) where is_default;
alter table public.spec_definitions drop constraint spec_definitions_data_type_check, add constraint spec_type_valid check(data_type in ('text','number','boolean','text_array','number_array')), add column group_name text, add column is_filterable boolean not null default true, add column is_highlighted boolean not null default false;
alter table public.product_images add column variant_id uuid, add column alt_text text, add column image_type text not null default 'photo' check(image_type in ('photo','pinout','schematic','dimensions','package','application')), add constraint image_variant_product_fk foreign key(product_id,variant_id) references public.product_variants(product_id,id) on delete cascade;
create table public.product_documents(id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, variant_id uuid, title text not null, description text, document_type text not null check(document_type in ('datasheet','pinout','schematic','manual','reference','code','cad','other')), url text not null, file_size bigint check(file_size>=0), version text, sort_order int not null default 0, created_at timestamptz not null default now(), foreign key(product_id,variant_id) references public.product_variants(product_id,id) on delete cascade);
create table public.product_relationships(id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, related_product_id uuid not null references public.products(id) on delete cascade, variant_id uuid, related_variant_id uuid, relationship_type text not null check(relationship_type in ('compatible_accessory','frequently_bought_together','alternative','related')), sort_order int not null default 0, check(product_id<>related_product_id), foreign key(product_id,variant_id) references public.product_variants(product_id,id) on delete cascade, foreign key(related_product_id,related_variant_id) references public.product_variants(product_id,id) on delete cascade, unique nulls not distinct(product_id,related_product_id,variant_id,related_variant_id,relationship_type));
create table public.shipping_methods(id uuid primary key default gen_random_uuid(), code text unique not null, name text not null, fee numeric(12,0) not null check(fee>=0), is_active boolean not null default false, is_test boolean not null default true);
alter table public.orders add column idempotency_key uuid unique, add column request_hash text, add column inventory_status text not null default 'legacy' check(inventory_status in ('legacy','deducted','restored')), add column shipping_method_id uuid references public.shipping_methods(id), add constraint order_money_valid check(subtotal>=0 and shipping_fee>=0 and discount>=0 and total>=0 and total=subtotal+shipping_fee-discount) not valid;
alter table public.order_items add column product_id uuid references public.products(id) on delete set null, add column sku_snapshot text, add constraint item_price_valid check(price>=0) not valid;
alter table public.order_items disable trigger order_items_stats;
update public.order_items oi set product_id=v.product_id, sku_snapshot=v.sku from public.product_variants v where v.id=oi.variant_id;
alter table public.order_items enable trigger order_items_stats;
alter table public.coupons add constraint coupon_value_valid check(value>=0 and min_order>=0 and (discount_type<>'percent' or value<=100));
create index documents_product_idx on public.product_documents(product_id,variant_id);
create index relationships_product_idx on public.product_relationships(product_id,relationship_type);
create index orders_user_idx on public.orders(user_id,created_at desc);
create index order_items_product_idx on public.order_items(product_id);
create index variants_sku_trgm_idx on public.product_variants using gin(sku gin_trgm_ops);
create index products_active_category_price_idx on public.products(category_id,price_from,id) where status='active';
-- Category cycle protection; serialize hierarchy edits.
create function public.guard_category_tree() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(827314);
 if exists(with recursive ancestors(id,parent_id) as (select c.id,c.parent_id from public.categories c where c.id=new.parent_id union select c.id,c.parent_id from public.categories c join ancestors a on c.id=a.parent_id) select 1 from ancestors where id=new.id) or new.parent_id=new.id then raise exception 'CATEGORY_CYCLE'; end if;
 return new;
end $$;
create trigger guard_category_tree before insert or update of parent_id on public.categories for each row execute function public.guard_category_tree();
-- Visibility helper bypasses recursive RLS safely; exposes only a boolean.
create function public.category_is_visible(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 with recursive ancestors(id,parent_id,is_active) as (select c.id,c.parent_id,c.is_active from public.categories c where c.id=p_id union select c.id,c.parent_id,c.is_active from public.categories c join ancestors a on c.id=a.parent_id) select coalesce(bool_and(is_active) and bool_or(parent_id is null),false) from ancestors;
$$;
revoke all on function public.category_is_visible(uuid) from public;
grant execute on function public.category_is_visible(uuid) to anon,authenticated,service_role;
alter table public.product_documents enable row level security;
alter table public.product_relationships enable row level security;
alter table public.shipping_methods enable row level security;
drop policy "catalogue public read" on public.categories;
create policy category_visible on public.categories for select to anon,authenticated using(public.category_is_visible(id));
drop policy "catalogue public read" on public.products;
create policy product_visible on public.products for select to anon,authenticated using(status='active' and public.category_is_visible(category_id));
drop policy "catalogue public read" on public.product_variants;
create policy variant_visible on public.product_variants for select to anon,authenticated using(is_active and exists(select 1 from public.products p where p.id=product_id));
drop policy "catalogue public read" on public.price_tiers;
create policy tier_visible on public.price_tiers for select to anon,authenticated using(exists(select 1 from public.product_variants v where v.id=variant_id));
drop policy "catalogue public read" on public.product_images;
create policy image_visible on public.product_images for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)));
create policy document_visible on public.product_documents for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)));
create policy relationship_visible on public.product_relationships for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and exists(select 1 from public.products p where p.id=related_product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)) and (related_variant_id is null or exists(select 1 from public.product_variants v where v.id=related_variant_id)));
drop policy "spec definitions public read" on public.spec_definitions;
create policy spec_visible on public.spec_definitions for select to anon,authenticated using(public.category_is_visible(category_id));
drop policy "coupons public read" on public.coupons;
drop policy "checkout insert order" on public.orders;
drop policy "checkout insert order items" on public.order_items;
create policy own_order_read on public.orders for select to authenticated using(user_id=auth.uid());
create policy own_items_read on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid()));
drop policy "reviews public read" on public.reviews;
create policy review_visible on public.reviews for select to anon,authenticated using(is_approved and exists(select 1 from public.products p where p.id=product_id));
drop policy "reviews insert" on public.reviews;
create policy review_submit on public.reviews for insert to authenticated with check(user_id=auth.uid() and not is_approved and exists(select 1 from public.products p where p.id=product_id));
-- Explicit grants; do not grant broad access to new tables.
revoke all on public.categories,public.brands,public.products,public.product_variants,public.price_tiers,public.product_images,public.spec_definitions,public.product_documents,public.product_relationships,public.shipping_methods,public.orders,public.order_items,public.profiles,public.favorites,public.reviews,public.articles,public.coupons from anon,authenticated;
grant select on public.categories,public.brands,public.products,public.product_variants,public.price_tiers,public.product_images,public.spec_definitions,public.product_documents,public.product_relationships,public.articles to anon,authenticated;
grant select(id,product_id,rating,comment,created_at) on public.reviews to anon,authenticated;
grant insert(product_id,user_id,rating,comment) on public.reviews to authenticated;
grant select on public.orders,public.order_items,public.profiles,public.favorites to authenticated;
grant insert(id,full_name,phone,address),update(full_name,phone,address) on public.profiles to authenticated;
grant insert(user_id,product_id),delete on public.favorites to authenticated;
grant all on public.product_documents,public.product_relationships,public.shipping_methods to service_role;
revoke all on public.product_listings from anon,authenticated;
grant select on public.product_listings to anon,authenticated;
-- Replace unsafe lookup with restricted server-only result. Server must verify guest proof and rate-limit.
drop function public.lookup_order(text,text);
create function public.lookup_order(p_code text,p_phone text) returns table(lookup_code text,status text,payment_status text,total numeric,created_at timestamptz) language sql stable security invoker set search_path='' as $$ select o.lookup_code,o.status,o.payment_status,o.total,o.created_at from public.orders o where o.lookup_code=p_code and o.phone=p_phone $$;
revoke all on function public.lookup_order(text,text) from public,anon,authenticated;
grant execute on function public.lookup_order(text,text) to service_role;
-- Derived statistics: trusted trigger context, active variants only, historical product snapshot.
create or replace function public.recompute_product_stats(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.products p set price_from=(select min(price) from public.product_variants where product_id=p_id and is_active),price_to=(select max(price) from public.product_variants where product_id=p_id and is_active),in_stock=exists(select 1 from public.product_variants where product_id=p_id and is_active and stock>=min_order_qty),sold_count=(select coalesce(sum(i.quantity),0) from public.order_items i join public.orders o on o.id=i.order_id where i.product_id=p_id and o.status<>'cancelled'),rating_avg=(select coalesce(avg(rating),0) from public.reviews where product_id=p_id and is_approved),rating_count=(select count(*) from public.reviews where product_id=p_id and is_approved) where p.id=p_id;
$$;
create or replace function public.on_variant_change() returns trigger language plpgsql security definer set search_path='' as $$ begin if tg_op<>'INSERT' then perform public.recompute_product_stats(old.product_id); end if; if tg_op<>'DELETE' then perform public.recompute_product_stats(new.product_id); end if; return null; end $$;
create or replace function public.on_review_change() returns trigger language plpgsql security definer set search_path='' as $$ begin if tg_op<>'INSERT' then perform public.recompute_product_stats(old.product_id); end if; if tg_op<>'DELETE' then perform public.recompute_product_stats(new.product_id); end if; return null; end $$;
create or replace function public.on_order_item_change() returns trigger language plpgsql security definer set search_path='' as $$ begin if tg_op<>'INSERT' then perform public.recompute_product_stats(old.product_id); end if; if tg_op<>'DELETE' then perform public.recompute_product_stats(new.product_id); end if; return null; end $$;
create or replace function public.on_order_status_change() returns trigger language plpgsql security definer set search_path='' as $$ begin if old.status is distinct from new.status then perform public.recompute_product_stats(i.product_id) from (select distinct product_id from public.order_items where order_id=new.id) i; end if; return new; end $$;
revoke all on function public.recompute_product_stats(uuid),public.on_variant_change(),public.on_review_change(),public.on_order_item_change(),public.on_order_status_change(),public.guard_category_tree(),public.set_updated_at() from public,anon,authenticated;
grant execute on function public.recompute_product_stats(uuid) to service_role;
-- Rebuild listing view to expose new fields explicitly at end (preserves old column ordering).
-- Existing view remains valid; DAL may fetch added columns from products directly.
-- Storage: public assets are intentionally public; no anonymous/authenticated writes to these buckets.
update storage.buckets set file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'] where id='product-images';
update storage.buckets set file_size_limit=26214400,allowed_mime_types=array['application/pdf'] where id='datasheets';
create policy machmo_catalog_storage_no_user_insert on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id not in ('product-images','datasheets'));
create policy machmo_catalog_storage_no_user_update on storage.objects as restrictive for update to anon,authenticated using(bucket_id not in ('product-images','datasheets')) with check(bucket_id not in ('product-images','datasheets'));
create policy machmo_catalog_storage_no_user_delete on storage.objects as restrictive for delete to anon,authenticated using(bucket_id not in ('product-images','datasheets'));
select public.recompute_product_stats(id) from public.products;

-- Clear table AND column grants, including grants inherited from PUBLIC.
do $$ declare r record; t text; begin
 foreach t in array array['categories','brands','products','product_variants','price_tiers','product_images','spec_definitions','product_documents','product_relationships','shipping_methods','orders','order_items','profiles','favorites','reviews','articles','coupons'] loop
 execute format('revoke all on public.%I from public', t);
 end loop;
 for r in select table_name,column_name from information_schema.column_privileges
 where table_schema='public' and grantee in ('PUBLIC','anon','authenticated') loop
 execute format('revoke all (%I) on public.%I from public,anon,authenticated',r.column_name,r.table_name);
 end loop;
end $$;
-- Restore precisely the supported column privileges after removing legacy grants.
grant select on public.categories,public.brands,public.products,public.product_variants,public.price_tiers,public.product_images,public.spec_definitions,public.product_documents,public.product_relationships,public.articles to anon,authenticated;
grant select(id,product_id,rating,comment,created_at) on public.reviews to anon,authenticated;
grant insert(product_id,user_id,rating,comment) on public.reviews to authenticated;
grant select on public.orders,public.order_items,public.profiles,public.favorites to authenticated;
grant insert(id,full_name,phone,address),update(full_name,phone,address) on public.profiles to authenticated;
grant insert(user_id,product_id),delete on public.favorites to authenticated;
-- Restrictive policies AND with every permissive legacy policy.
create policy category_visibility_fence on public.categories as restrictive for select to anon,authenticated using(public.category_is_visible(id));
create policy product_visibility_fence on public.products as restrictive for select to anon,authenticated using(status='active' and public.category_is_visible(category_id));
create policy variant_visibility_fence on public.product_variants as restrictive for select to anon,authenticated using(is_active and exists(select 1 from public.products p where p.id=product_id));
create policy tier_visibility_fence on public.price_tiers as restrictive for select to anon,authenticated using(exists(select 1 from public.product_variants v where v.id=variant_id));
create policy image_visibility_fence on public.product_images as restrictive for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)));
create policy document_visibility_fence on public.product_documents as restrictive for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)));
create policy relationship_visibility_fence on public.product_relationships as restrictive for select to anon,authenticated using(exists(select 1 from public.products p where p.id=product_id) and exists(select 1 from public.products p where p.id=related_product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id)) and (related_variant_id is null or exists(select 1 from public.product_variants v where v.id=related_variant_id)));
create policy spec_visibility_fence on public.spec_definitions as restrictive for select to anon,authenticated using(public.category_is_visible(category_id));
create policy own_order_fence on public.orders as restrictive for select to anon,authenticated using(user_id=(select auth.uid()));
create policy own_items_fence on public.order_items as restrictive for select to anon,authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
create policy reviews_read_fence on public.reviews as restrictive for select to anon,authenticated using(is_approved and exists(select 1 from public.products p where p.id=product_id));
create policy reviews_submit_fence on public.reviews as restrictive for insert to authenticated with check(user_id=(select auth.uid()) and not is_approved and exists(select 1 from public.products p where p.id=product_id));
create policy own_profile_fence on public.profiles as restrictive for all to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy own_favorites_fence on public.favorites as restrictive for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy articles_read_fence on public.articles as restrictive for select to anon,authenticated using(is_published);
-- Block client mutation even if a future broad permissive policy is accidentally added.
create policy orders_insert_fence on public.orders as restrictive for insert to anon,authenticated with check(false);
create policy items_insert_fence on public.order_items as restrictive for insert to anon,authenticated with check(false);
revoke all on public.product_listings from public;
alter table public.products add column data_verified boolean not null default false,
 add column genuineness_evidence text,
 add column catalog_content jsonb not null default '{}' check(jsonb_typeof(catalog_content)='object');
alter table public.categories add column ui_metadata jsonb not null default '{}' check(jsonb_typeof(ui_metadata)='object');
alter table public.product_variants add column catalog_content jsonb not null default '{}' check(jsonb_typeof(catalog_content)='object');
-- Never silently reinterpret unit-bearing legacy strings as numeric specs.
-- Inheritance: nearest ancestor definition overrides the same key; variant specs override product specs.
create function private.effective_spec_definitions(p_category uuid)
returns table(key text,label text,data_type text,unit text,group_name text,is_filterable boolean,is_highlighted boolean)
language sql stable security definer set search_path='' as $$
 with recursive ancestors as (
 select c.id,c.parent_id,0 depth from public.categories c where c.id=p_category
 union all select c.id,c.parent_id,a.depth+1 from public.categories c join ancestors a on c.id=a.parent_id
 ) select distinct on(d.key) d.key,d.label,d.data_type,d.unit,d.group_name,d.is_filterable,d.is_highlighted
 from ancestors a join public.spec_definitions d on d.category_id=a.id order by d.key,a.depth;
$$;
create function private.validate_specs(p_category uuid,p_specs jsonb) returns void
language plpgsql stable security definer set search_path='' as $$
declare kv record; d record; value_type text;
begin
 if jsonb_typeof(p_specs)<>'object' then raise exception 'SPECS_OBJECT_REQUIRED'; end if;
 for kv in select * from jsonb_each(p_specs) loop
 select * into d from private.effective_spec_definitions(p_category) x where x.key=kv.key;
 if not found then raise exception 'UNKNOWN_SPEC_KEY: %',kv.key; end if;
 value_type:=jsonb_typeof(kv.value);
 if (d.data_type='text' and value_type<>'string') or (d.data_type='number' and value_type<>'number')
 or (d.data_type='boolean' and value_type<>'boolean') then raise exception 'SPEC_TYPE_MISMATCH: %',kv.key; end if;
 if d.data_type in ('text_array','number_array') then
 if value_type<>'array' then raise exception 'SPEC_ARRAY_REQUIRED: %',kv.key; end if;
 if exists(select 1 from jsonb_array_elements(kv.value) x where jsonb_typeof(x)<>case when d.data_type='text_array' then 'string' else 'number' end)
 then raise exception 'SPEC_ARRAY_ELEMENT_TYPE: %',kv.key; end if;
 end if;
 -- Numeric values use definition.unit canonically; strings with units require text definitions.
 if d.data_type in ('number','number_array') and d.unit is not null and length(trim(d.unit))=0 then raise exception 'SPEC_INVALID_UNIT'; end if;
 end loop;
end $$;
create function private.validate_product(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare p public.products; v record;
begin
 select * into p from public.products where id=p_id;
 if not found or p.status<>'active' then return; end if;
 if not public.category_is_visible(p.category_id) then raise exception 'PUBLISH_ACTIVE_CATEGORY_REQUIRED: %',p.id; end if;
 if p.selling_unit not in ('cái','bộ','gói','cuộn','mét','chiếc') then raise exception 'PUBLISH_UNKNOWN_UNIT: %',p.id; end if;
 if p.is_genuine is true and nullif(trim(p.genuineness_evidence),'') is null then raise exception 'PUBLISH_GENUINENESS_EVIDENCE_REQUIRED: %',p.id; end if;
 if not exists(select 1 from public.product_variants where product_id=p.id and is_active)
 or (select count(*) from public.product_variants where product_id=p.id and is_active and is_default)<>1
 then raise exception 'PUBLISH_ACTIVE_DEFAULT_VARIANT_REQUIRED: %',p.id; end if;
 if exists(select 1 from jsonb_array_elements(p.package_contents||p.technical_warnings) x where jsonb_typeof(x)<>'string') then raise exception 'PRODUCT_STRING_ARRAY_REQUIRED'; end if;
 perform private.validate_specs(p.category_id,p.specs);
 for v in select * from public.product_variants where product_id=p.id and is_active loop
 perform private.validate_specs(p.category_id,p.specs||v.specs);
 if exists(select 1 from (
 select t.price,lag(t.price,1,v.price) over(order by t.min_qty) previous,t.min_qty
 from public.price_tiers t where t.variant_id=v.id
 ) tiers where price>previous or price>v.price or min_qty<v.min_order_qty or (min_qty-v.min_order_qty)%v.quantity_step<>0)
 then raise exception 'INVALID_PRICE_TIERS: %',v.id; end if;
 end loop;
end $$;
create function private.validate_catalog_change() returns trigger language plpgsql security definer set search_path='' as $$
declare pid uuid;
begin
 if tg_table_name='products' then
 if tg_op<>'DELETE' then perform private.validate_product(new.id); end if;
 elsif tg_table_name='product_variants' then
 if tg_op<>'INSERT' then perform private.validate_product(old.product_id); end if;
 if tg_op<>'DELETE' then perform private.validate_product(new.product_id); end if;
 elsif tg_table_name='price_tiers' then
 if tg_op<>'INSERT' then select product_id into pid from public.product_variants where id=old.variant_id; perform private.validate_product(pid); end if;
 if tg_op<>'DELETE' then select product_id into pid from public.product_variants where id=new.variant_id; perform private.validate_product(pid); end if;
 else
 -- Changes to definitions/hierarchy can invalidate descendants. Small catalog: validate all at commit.
 -- Category deactivation intentionally hides descendants; do not unpublish or mutate existing products.
 if tg_table_name='categories' then return null; end if;
 for pid in select id from public.products where status='active' order by id loop perform private.validate_product(pid); end loop;
 end if;
 return null;
end $$;
do $$ declare t text; begin
 foreach t in array array['products','product_variants','price_tiers','spec_definitions'] loop
 execute format('create constraint trigger catalog_valid_at_commit after insert or update or delete on public.%I deferrable initially deferred for each row execute function private.validate_catalog_change()',t);
 end loop;
end $$;
-- Guard tree is now protected by MVCC mutex before the row trigger runs, including RR/serializable.
create or replace function public.category_descendant_ids(root_id uuid) returns setof uuid language sql stable security invoker set search_path='' as $$
 with recursive tree as (select id from public.categories where id=root_id union select c.id from public.categories c join tree t on c.parent_id=t.id) select id from tree;
$$;
-- Existing active products without visible categories are intentionally excluded by RLS.
-- Validate visible legacy products only; report incompatible genuine/spec/default data instead of inventing it.
do $$ declare pid uuid; begin
 for pid in select id from public.products where status='active' and public.category_is_visible(category_id) loop perform private.validate_product(pid); end loop;
end $$;
create index variants_mpn_trgm_idx on public.product_variants using gin(mpn gin_trgm_ops);
create index products_mpn_trgm_idx on public.products using gin(mpn gin_trgm_ops);
create index variants_specs_idx on public.product_variants using gin(specs);
create index orders_shipping_idx on public.orders(shipping_method_id);
create index images_variant_idx on public.product_images(variant_id);
create index documents_variant_idx on public.product_documents(variant_id);
create index relationships_related_idx on public.product_relationships(related_product_id);
-- Trigger helper functions are never public APIs.
revoke all on all functions in schema private from public,anon,authenticated;
revoke all on function public.category_descendant_ids(uuid) from public;
grant execute on function public.category_descendant_ids(uuid) to anon,authenticated,service_role;
-- Spec definitions and product updates must retain these invariants even for trusted scripts.
commit;
