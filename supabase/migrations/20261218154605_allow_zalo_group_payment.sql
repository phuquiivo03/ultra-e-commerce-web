begin;

create or replace function public.create_order(p_request jsonb,p_actor_user uuid,p_guest_session_hash text,p_guest_proof_hash text,
 p_allow_test boolean default false,p_payment_config jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; existing boolean; reference text; scope_key text;
begin
 if (p_request->>'paymentMethod') is distinct from 'bank_transfer' then
  raise exception 'PAYMENT_METHOD_UNSUPPORTED';
 end if;
 perform private.acquire_catalog_lock();
 scope_key:=case when p_actor_user is not null then 'user:'||p_actor_user::text else 'guest:'||p_guest_session_hash end;
 existing:=exists(select 1 from private.checkout_requests where scope=scope_key and idempotency_key=(p_request->>'idempotencyKey')::uuid);
 if not existing then
  if p_payment_config is null or jsonb_typeof(p_payment_config)<>'object'
   or coalesce(p_payment_config->>'bankBin','') !~ '^[0-9]{6}$'
   or length(trim(coalesce(p_payment_config->>'bankName',''))) not between 2 and 80
   or coalesce(p_payment_config->>'accountNumber','') !~ '^[0-9]{6,19}$'
   or coalesce(p_payment_config->>'accountName','') !~ '^[A-Z][A-Z0-9 ]{4,49}$'
   or coalesce(p_payment_config->>'zaloUrl','') !~ '^https://zalo[.]me/(g/)?[A-Za-z0-9_-]{3,100}$'
   or (select count(*) from jsonb_object_keys(p_payment_config))<>5
  then raise exception 'PAYMENT_CONFIGURATION_REQUIRED'; end if;
 end if;
 result:=private.create_order_before_vietqr(p_request,p_actor_user,p_guest_session_hash,p_guest_proof_hash,p_allow_test);
 if not existing then
  if (result->>'total')::numeric<=0 then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
  reference:='MM'||upper(encode(extensions.gen_random_bytes(10),'hex'));
  update public.orders set payment_reference=reference,payment_bank_snapshot=p_payment_config where id=(result->>'id')::uuid;
 end if;
 return result;
end $$;

commit;
