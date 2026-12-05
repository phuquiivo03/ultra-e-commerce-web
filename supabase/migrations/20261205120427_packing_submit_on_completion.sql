begin;

-- Submit one browser draft, preserving the existing packing validators/audit
-- operations inside one transaction. Incomplete submissions save progress and
-- return actionable issues; malformed/stale submissions roll back entirely.
create function private.admin_submit_order_packing(p_id uuid,p_version bigint,p_checks jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders; r record; v bigint; cv bigint; result jsonb; issues jsonb; snapshot jsonb;
begin
 perform private.require_order_permission('orders.packing.manage');
 perform private.acquire_catalog_lock();
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 perform private.require_order_permission('orders.packing.manage');
 if p_version is null or o.version<>p_version then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
 if o.status<>'packing' then raise exception 'PACKING_NOT_EDITABLE'; end if;
 if o.packed_at is not null then raise exception 'PACKING_LOCKED'; end if;
 if jsonb_typeof(p_checks) is distinct from 'array' then raise exception 'PACKING_SELECTION_INVALID'; end if;
 if jsonb_array_length(p_checks) not between 1 and 50
  or jsonb_array_length(p_checks)<>(select count(*) from public.order_items where order_id=p_id)
  or jsonb_array_length(p_checks)<>(select count(distinct (e->>'itemId')::uuid) from jsonb_array_elements(p_checks) e)
  or exists(select 1 from jsonb_array_elements(p_checks) e left join public.order_items i on i.id=(e->>'itemId')::uuid and i.order_id=p_id where i.id is null)
 then raise exception 'PACKING_SELECTION_INVALID'; end if;
 perform pc.id from public.order_item_packing_checks pc join public.order_items i on i.id=pc.order_item_id
  where i.order_id=p_id order by pc.order_item_id for update of pc;

 -- Check every version and quantity before any mutation, including unchanged
 -- items. A late conflict must never partially save the browser's draft.
 for r in select e payload,i.quantity,pc.version from jsonb_array_elements(p_checks) e
  join public.order_items i on i.id=(e->>'itemId')::uuid
  left join public.order_item_packing_checks pc on pc.order_item_id=i.id loop
  if jsonb_typeof(r.payload->'checkVersion') is distinct from 'number' or (r.payload->>'checkVersion')::numeric is distinct from r.version::numeric
   then raise exception 'ORDER_CONFLICT' using errcode='40001'; end if;
  if jsonb_typeof(r.payload->'quantity') is distinct from 'number' then raise exception 'PACKING_QUANTITY'; end if;
  if (r.payload->>'quantity')::numeric<>trunc((r.payload->>'quantity')::numeric)
   or (r.payload->>'quantity')::numeric not between 0 and r.quantity then raise exception 'PACKING_QUANTITY'; end if;
 end loop;
 v:=o.version;
 for r in select e payload,pc.* from jsonb_array_elements(p_checks) e
  join public.order_item_packing_checks pc on pc.order_item_id=(e->>'itemId')::uuid order by pc.order_item_id loop
  cv:=r.version;
  if (r.payload->>'quantity')::int<>r.checked_quantity then
   result:=private.admin_order_operations(p_id,v,'check',jsonb_build_object('itemId',r.order_item_id,'checkVersion',cv,'quantity',r.payload->'quantity'));
   v:=(result->>'version')::bigint; cv:=(result->>'checkVersion')::bigint;
  end if;
  if nullif(r.payload->>'discrepancyType','') is not null then
   if r.discrepancy_type is distinct from (r.payload->>'discrepancyType') or r.discrepancy_note is distinct from trim(r.payload->>'discrepancyNote') then
    result:=private.admin_order_operations(p_id,v,'discrepancy',jsonb_build_object('itemId',r.order_item_id,'checkVersion',cv,'type',r.payload->>'discrepancyType','note',r.payload->>'discrepancyNote'));
    v:=(result->>'version')::bigint;
   end if;
  elsif r.discrepancy_type is not null then
   result:=private.admin_order_operations(p_id,v,'resolve',jsonb_build_object('itemId',r.order_item_id,'checkVersion',cv,'note',r.payload->>'resolutionNote'));
   v:=(result->>'version')::bigint;
  end if;
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('order_item_id',i.id,'product_name',i.product_name,'required_quantity',i.quantity,
  'checked_quantity',pc.checked_quantity,'discrepancy_type',pc.discrepancy_type) order by i.id),'[]') into issues
  from public.order_items i join public.order_item_packing_checks pc on pc.order_item_id=i.id
  where i.order_id=p_id and (pc.checked_quantity<>i.quantity or pc.discrepancy_type is not null);
 if jsonb_array_length(issues)=0 then
  result:=private.admin_order_operations(p_id,v,'packed','{}'); v:=(result->>'version')::bigint;
 end if;
 snapshot:=private.admin_order_p1(p_id,0);
 return jsonb_build_object('completed',jsonb_array_length(issues)=0,'version',v,'packedAt',snapshot->'packed_at','checks',snapshot->'checks','issues',issues);
end $$;
create function public.admin_submit_order_packing(p_id uuid,p_version bigint,p_checks jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.admin_submit_order_packing(p_id,p_version,p_checks); $$;
revoke all on function private.admin_submit_order_packing(uuid,bigint,jsonb),public.admin_submit_order_packing(uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.admin_submit_order_packing(uuid,bigint,jsonb),public.admin_submit_order_packing(uuid,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
