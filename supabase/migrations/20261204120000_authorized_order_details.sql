begin;

-- Recipient details are returned only by get_order, after the existing
-- owner/session/proof check. Checkout creation keeps using order_result and
-- therefore continues to omit personal data from its response.
create function private.authorized_order_details(p_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.order_result(o.id) || jsonb_build_object(
    'recipientName', o.customer_name,
    'phone', o.phone,
    'address', o.address,
    'note', o.note,
    'canCancel', o.status in ('new', 'confirmed')
      and o.payment_status <> 'paid'
      and o.inventory_status = 'deducted'
      and not exists (
        select 1 from public.order_items i
        where i.order_id = o.id and i.variant_id is null
      ),
    'shippingIsTest', coalesce(s.is_test, false)
  )
  from public.orders o
  left join public.shipping_methods s on s.id = o.shipping_method_id
  where o.id = p_order;
$$;

create or replace function public.get_order(
  p_code text,
  p_actor_user uuid,
  p_session_hash text,
  p_proof_hash text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.authorized_order_details(
    private.authorized_order(p_code, p_actor_user, p_session_hash, p_proof_hash)
  );
$$;

revoke all on function private.authorized_order_details(uuid) from public, anon, authenticated;
revoke all on function public.get_order(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.get_order(text, uuid, text, text) to service_role;

commit;
