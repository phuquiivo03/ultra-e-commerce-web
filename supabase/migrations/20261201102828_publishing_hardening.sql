begin;
-- Publication needs a visible category. Inventory/statistics updates to an already hidden
-- product must still be possible, especially when cancelling an order after deactivation.
create function private.guard_publish_transition() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='active' and (tg_op='INSERT' or old.status is distinct from 'active' or old.category_id is distinct from new.category_id)
 and not public.category_is_visible(new.category_id) then raise exception 'PUBLISH_ACTIVE_CATEGORY_REQUIRED'; end if;
 return new;
end $$;
create trigger product_publish_transition before insert or update of status,category_id on public.products for each row execute function private.guard_publish_transition();
-- Preserve every other validation rule from catalog V2.
do $$ declare definition text; begin
 select pg_get_functiondef('private.validate_product(uuid)'::regprocedure) into definition;
 definition:=replace(definition,'if not public.category_is_visible(p.category_id) then raise exception ''PUBLISH_ACTIVE_CATEGORY_REQUIRED: %'',p.id; end if;','');
 execute definition;
end $$;
-- Only safe order-summary columns are exposed even to the order owner.
revoke select on public.orders from authenticated;
grant select(id,lookup_code,user_id,payment_method,payment_status,status,subtotal,shipping_fee,discount,total,created_at,inventory_status) on public.orders to authenticated;
-- Minimum-index coverage for FK operations and public query plans.
create index if not exists order_items_variant_idx on public.order_items(variant_id);
create index if not exists orders_user_fk_idx on public.orders(user_id);
create index if not exists relationships_variant_idx on public.product_relationships(variant_id);
create index if not exists relationships_related_variant_idx on public.product_relationships(related_variant_id);
revoke all on function private.guard_publish_transition() from public,anon,authenticated;
commit;
