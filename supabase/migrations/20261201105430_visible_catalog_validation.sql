begin;
-- Hidden legacy products remain hidden. Only products becoming visible must satisfy
-- inherited definitions during a global hierarchy/definition edit.
do $$ declare definition text; needle text:='for pid in select id from public.products where status=''active'' order by id loop'; begin
 select pg_get_functiondef('private.validate_catalog_change()'::regprocedure) into definition;
 if position(needle in definition)=0 then raise exception 'CATALOG_VALIDATION_DEFINITION_DRIFT_REVIEW_REQUIRED'; end if;
 definition:=replace(definition,needle,'for pid in select id from public.products where status=''active'' and public.category_is_visible(category_id) order by id loop');
 execute definition;
end $$;
commit;
