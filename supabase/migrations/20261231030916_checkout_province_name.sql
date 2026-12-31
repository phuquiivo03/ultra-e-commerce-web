begin;

-- Use the name resolved by the checkout API for the address snapshot while preserving the retry digest.
do $$
declare
  definition text := pg_get_functiondef('private.create_order_before_vietqr(jsonb,uuid,text,text,boolean)'::regprocedure);
  old_address text := $old$address_value := trim(p_request->>'address')||', '||(p_request->>'ward')||', '||(p_request->>'city');$old$;
  new_address text := $new$address_value := trim(p_request->>'address')||', '||(p_request->>'ward')||', '||coalesce(nullif(p_request->>'cityName',''),p_request->>'city');$new$;
begin
  if position(old_address in definition) = 0 then
    raise exception 'CREATE_ORDER_ADDRESS_DEFINITION_DRIFT_REVIEW_REQUIRED';
  end if;
  execute replace(definition, old_address, new_address);
end $$;

commit;
