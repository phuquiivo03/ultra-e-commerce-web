begin;
-- Category-wide price buckets count distinct products across active variants.
-- Boundaries match the existing UI, including exactly 1,000,000 VND in 500k-1m.
do $$ declare definition text; needle text:=' union all select id,''origin'','; begin
 select pg_get_functiondef('public.catalog_search(text,jsonb,text,text,integer,integer)'::regprocedure) into definition;
 if position(needle in definition)=0 then raise exception 'CATALOG_SEARCH_DEFINITION_DRIFT_REVIEW_REQUIRED'; end if;
 definition:=replace(definition,needle,$patch$
 union all select id,'price',case when price<100000 then 'under-100k' when price<300000 then '100k-300k' when price<500000 then '300k-500k' when price<1000001 then '500k-1m' else 'over-1m' end from candidates
 union all select id,'origin',$patch$);
 execute definition;
end $$;
commit;
