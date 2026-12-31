do $$
declare
  definition text := pg_get_functiondef('private.admin_update_inventory(jsonb)'::regprocedure);
begin
  if position('''product_variant''' in definition) = 0 then
    raise exception 'INVENTORY_AUDIT_DEFINITION_DRIFT';
  end if;
  execute replace(definition, '''product_variant''', '''variant''');
end;
$$;
