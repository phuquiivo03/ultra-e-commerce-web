begin;
-- Versioned hardening: malformed JSON scalars are rejected before any locks or writes.
do $$ declare definition text; needle text:=' if jsonb_typeof(p_request)<>''object'' or'; begin
 select pg_get_functiondef('public.create_order(jsonb,uuid,text,text,boolean)'::regprocedure) into definition;
 if position(needle in definition)=0 then raise exception 'CREATE_ORDER_DEFINITION_DRIFT_REVIEW_REQUIRED'; end if;
 definition:=replace(definition,needle,$patch$
 if exists(select 1 from (values ('idempotencyKey'),('shippingMethodId'),('paymentMethod'),('name'),('phone'),('city'),('ward'),('address')) required(key)
 where jsonb_typeof(p_request->required.key) is distinct from 'string')
 or exists(select 1 from (values ('email'),('note'),('coupon')) optional(key)
 where p_request ? optional.key and jsonb_typeof(p_request->optional.key)<>'string')
 or (p_request ? 'invoice' and jsonb_typeof(p_request->'invoice')<>'boolean')
 then raise exception 'INVALID_REQUEST_FIELDS'; end if;
 if jsonb_typeof(p_request)<>'object' or$patch$);
 definition:=replace(definition,'not p_allow_test','not coalesce(p_allow_test,false)');
 execute definition;
end $$;
-- Existing violations must be reconciled by an operator; no monetary history is rewritten.
do $$ begin
 if exists(select 1 from public.orders where subtotal<0 or shipping_fee<0 or discount<0 or total<0 or total<>subtotal+shipping_fee-discount)
 then raise exception 'RECONCILE_LEGACY_ORDER_AMOUNTS_BEFORE_VALIDATION'; end if;
 if exists(select 1 from public.order_items where price<0) then raise exception 'RECONCILE_LEGACY_ITEM_PRICES_BEFORE_VALIDATION'; end if;
end $$;
alter table public.orders validate constraint order_money_valid;
alter table public.order_items validate constraint item_price_valid;
commit;
