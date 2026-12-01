begin;
-- URL facet values are strings. Compare array elements in their text representation
-- so both typed number_array and text_array definitions can be filtered correctly.
do $$ declare definition text;
 needle text:='(c.effective_specs->f.key=to_jsonb(x) or c.effective_specs->f.key @> to_jsonb(array[x]) or c.effective_specs->>f.key=x)';
begin
 select pg_get_functiondef('public.catalog_search(text,jsonb,text,text,integer,integer)'::regprocedure) into definition;
 if position(needle in definition)=0 then raise exception 'CATALOG_ARRAY_PREDICATE_DRIFT_REVIEW_REQUIRED'; end if;
 definition:=replace(definition,needle,$patch$(case when jsonb_typeof(c.effective_specs->f.key)='array'
 then exists(select 1 from jsonb_array_elements_text(c.effective_specs->f.key) cell(value) where cell.value=x)
 else c.effective_specs->>f.key=x end)$patch$);
 execute definition;
end $$;
commit;
