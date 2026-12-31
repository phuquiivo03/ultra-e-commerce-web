begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(51);
select extensions.ok(current_setting('server_version_num')::int>=150000,'PostgreSQL 15+');
select extensions.ok((select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),'RLS enabled on every public table');
select extensions.ok(not has_table_privilege('anon','public.orders','INSERT'),'anon cannot insert orders');
select extensions.ok(not has_table_privilege('authenticated','public.order_items','INSERT'),'users cannot insert order lines');
select extensions.ok(not has_table_privilege('authenticated','public.product_variants','UPDATE'),'users cannot change inventory');
select extensions.ok(not has_column_privilege('authenticated','public.reviews','is_approved','INSERT'),'users cannot self-approve reviews');
select extensions.ok(not has_column_privilege('authenticated','public.reviews','user_id','SELECT'),'review author identifiers are private');
select extensions.ok(not has_column_privilege('authenticated','public.orders','phone','SELECT'),'raw order phone is private');
select extensions.ok(not has_function_privilege('anon','public.create_order(jsonb,uuid,text,text,boolean,jsonb)','EXECUTE'),'anon cannot call checkout RPC');
select extensions.ok(not has_function_privilege('authenticated','public.create_order(jsonb,uuid,text,text,boolean,jsonb)','EXECUTE'),'users cannot bypass checkout server');
select extensions.ok(not has_function_privilege('anon','public.cancel_order(text,uuid,text,text)','EXECUTE'),'anon cannot call cancellation RPC');
select extensions.ok(not has_function_privilege('authenticated','public.consume_rate_limit(text,int,int)','EXECUTE'),'rate-limit primitive is server-only');
select extensions.ok(has_function_privilege('authenticated','public.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE'),'authenticated users can call the permission-checked product save wrapper');
select extensions.ok(has_function_privilege('authenticated','private.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE'),'product save wrapper can execute its private helper');
select extensions.ok(not has_function_privilege('anon','private.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE'),'anonymous users cannot call the private product save helper');
select extensions.ok(not has_function_privilege('service_role','private.admin_save_product(uuid,timestamptz,jsonb,jsonb)','EXECUTE'),'service role cannot bypass the identity-checked product save helper');
select extensions.ok(has_function_privilege('service_role','public.create_order(jsonb,uuid,text,text,boolean,jsonb)','EXECUTE'),'trusted server can call checkout');
select extensions.ok(to_regprocedure('public.lookup_order(text,text)') is null,'legacy phone lookup removed');
select extensions.ok(not has_function_privilege('anon','public.report_bank_transfer(text,uuid,text,text)','EXECUTE'),'anonymous clients cannot report arbitrary transfers');
select extensions.ok(not has_function_privilege('authenticated','public.report_bank_transfer(text,uuid,text,text)','EXECUTE'),'customers must report through verified server context');
select extensions.ok(has_function_privilege('service_role','public.report_bank_transfer(text,uuid,text,text)','EXECUTE'),'trusted server can report an authorized transfer');
select extensions.ok(not has_function_privilege('service_role','private.create_order_before_vietqr(jsonb,uuid,text,text,boolean)','EXECUTE'),'retired checkout core cannot bypass payment configuration');
select extensions.ok(to_regprocedure('public.create_order(jsonb,uuid,text,text,boolean)') is null,'old public checkout signature is retired');
select extensions.ok((select reloptions @> array['security_invoker=true'] from pg_class where oid='public.product_listings'::regclass),'listing view respects RLS');
select extensions.ok((select count(*)=3 from pg_policies where schemaname='storage' and policyname like 'machmo_catalog_storage_no_user_%' and permissive='RESTRICTIVE'),'storage user writes are fenced');
select extensions.ok(has_table_privilege('service_role','public.products','SELECT'),'trusted publisher can inspect products without default grants');
select extensions.ok(has_table_privilege('service_role','public.product_variants','SELECT'),'trusted uploader can verify variant ownership');
select extensions.ok(has_column_privilege('service_role','public.products','status','UPDATE'),'trusted publisher can update product status');
select extensions.ok(has_column_privilege('service_role','public.product_images','url','INSERT'),'trusted uploader can create image relationships');
select extensions.ok(has_column_privilege('service_role','public.product_images','sort_order','INSERT'),'trusted uploader can assign image ordering');
select extensions.ok((select relrowsecurity from pg_class where oid='public.profiles'::regclass),'customer profiles require row-level security');
select extensions.ok(not has_table_privilege('anon','public.profiles','SELECT'),'anonymous clients cannot read customer profiles');
select extensions.ok((select count(*)=1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='own_profile_fence' and permissive='RESTRICTIVE' and cmd='ALL' and qual like '%auth.uid%' and with_check like '%auth.uid%'),'customer profile fence restricts both row reads and writes');
select extensions.ok(not has_column_privilege('authenticated','public.profiles','id','UPDATE'),'customers cannot change profile identity');
select extensions.ok(not has_column_privilege('authenticated','public.profiles','created_at','UPDATE'),'customers cannot change profile creation time');
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000051'),('00000000-0000-0000-0000-000000000052');
insert into public.profiles(id,full_name,phone,address) values ('00000000-0000-0000-0000-000000000052','Khách hàng B','0912345678','Địa chỉ B');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
select extensions.ok((select count(*)=0 from public.profiles),'customer A cannot read customer B profile');
insert into public.profiles(id,full_name,phone,address) values ('00000000-0000-0000-0000-000000000051','Khách hàng A','0987654321','Địa chỉ A');
select extensions.ok((select count(*)=1 and bool_and(id='00000000-0000-0000-0000-000000000051'::uuid) from public.profiles),'customer A reads only their own profile after onboarding');
select extensions.throws_ok($$insert into public.profiles(id,full_name) values ('00000000-0000-0000-0000-000000000053','Khách hàng giả')$$,'42501',null,'customer A cannot create a profile for another identity');
do $$ declare changed int; begin
  update public.profiles set address='Địa chỉ mới A' where id='00000000-0000-0000-0000-000000000051';
  get diagnostics changed = row_count;
  perform set_config('test.profile_own_update_count',changed::text,true);
end $$;
select extensions.ok(current_setting('test.profile_own_update_count')='1','customer A can update their own profile');
do $$ declare changed int; begin
  update public.profiles set address='Bị sửa bởi A' where id='00000000-0000-0000-0000-000000000052';
  get diagnostics changed = row_count;
  perform set_config('test.profile_other_update_count',changed::text,true);
end $$;
select extensions.ok(current_setting('test.profile_other_update_count')='0','customer A cannot update customer B profile');
reset role;
select extensions.ok(
  not has_function_privilege('anon','public.admin_product_export()','EXECUTE')
  and not has_function_privilege('anon','private.admin_product_export()','EXECUTE'),
  'anonymous users cannot execute the product export RPC'
);
insert into public.user_roles(user_id, role_id)
select '00000000-0000-0000-0000-000000000051'::uuid, id from public.roles where name = 'product_manager'
union all
select '00000000-0000-0000-0000-000000000052', id from public.roles where name = 'admin';
insert into public.categories(id, slug, name)
values ('00000000-0000-0000-0000-000000000053', 'test-export-category', 'Danh mục xuất');
insert into public.products(id, slug, name, category_id, status, discount_percent) values
  ('00000000-0000-0000-0000-000000000054', 'test-export-hidden', 'Sản phẩm xuất', '00000000-0000-0000-0000-000000000053', 'hidden', 25),
  ('00000000-0000-0000-0000-000000000055', 'test-export-draft', 'Bản nháp xuất', null, 'draft', 0);
insert into public.product_variants(product_id, name, price, stock, is_active) values
  ('00000000-0000-0000-0000-000000000054', 'Kèm cáp', 100002, 7, true),
  ('00000000-0000-0000-0000-000000000054', 'Không kèm cáp', 80000, 0, false);
set local role authenticated;
select extensions.throws_ok('select public.admin_product_export()', '42501', 'FORBIDDEN', 'product managers cannot export');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000052',true);
select extensions.is(
  (select jsonb_agg(row_data order by row_data->>2)
   from jsonb_array_elements(public.admin_product_export()) as exported(row_data)
   where row_data->>0 = 'Sản phẩm xuất'),
  '[["Sản phẩm xuất","Danh mục xuất","Kèm cáp",75002,7,"Hoạt động"],["Sản phẩm xuất","Danh mục xuất","Không kèm cáp",60000,0,"Đã tắt"]]'::jsonb,
  'admins export hidden product variants with category, discounted price and exact stock'
);
select extensions.ok(
  public.admin_product_export() @> '[["Bản nháp xuất",null,null,null,null,null]]'::jsonb,
  'products without variants or category remain in the export'
);
reset role;
select extensions.ok(
  not has_function_privilege('anon','public.admin_update_inventory(jsonb)','EXECUTE')
  and not has_function_privilege('anon','private.admin_update_inventory(jsonb)','EXECUTE'),
  'anonymous users cannot execute the inventory RPC'
);
select set_config('test.inventory_batch', (
  select jsonb_agg(jsonb_build_object('id', id, 'expected_stock', stock, 'stock', stock + 3))::text
  from public.product_variants where product_id = '00000000-0000-0000-0000-000000000054'
), true);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
select extensions.throws_ok(
  $$select public.admin_update_inventory(current_setting('test.inventory_batch')::jsonb)$$,
  '42501', 'FORBIDDEN', 'product managers cannot adjust inventory'
);
reset role;
update public.user_roles set role_id = (select id from public.roles where name = 'inventory_manager')
where user_id = '00000000-0000-0000-0000-000000000051';
set local role authenticated;
select extensions.is(
  public.admin_update_inventory(current_setting('test.inventory_batch')::jsonb),
  2, 'inventory managers can update active and inactive variants together'
);
select extensions.throws_ok(
  $$select public.admin_update_inventory(
    jsonb_set(current_setting('test.inventory_batch')::jsonb, '{0,stock}', '-1')
  )$$, '22023', 'INVALID_INVENTORY_QUANTITY', 'negative stock is rejected'
);
reset role;
select set_config('test.inventory_conflict', (
  select jsonb_agg(jsonb_build_object('id', id, 'expected_stock', case when is_active then stock else stock - 1 end, 'stock', stock + 1) order by is_active desc)::text
  from public.product_variants where product_id = '00000000-0000-0000-0000-000000000054'
), true);
set local role authenticated;
select extensions.throws_ok(
  $$select public.admin_update_inventory(current_setting('test.inventory_conflict')::jsonb)$$,
  '40001', 'INVENTORY_CONFLICT', 'a stale second row aborts the batch'
);
reset role;
select extensions.is(
  (select array_agg(stock order by is_active desc) from public.product_variants where product_id = '00000000-0000-0000-0000-000000000054'),
  array[10, 3], 'the failed batch preserves both stock quantities'
);
select extensions.is(
  (select count(*)::integer from public.admin_audit_logs
   where action = 'inventory.adjusted' and entity_type = 'variant' and actor_id = '00000000-0000-0000-0000-000000000051'
   and (after_data->>'stock')::integer = (before_data->>'stock')::integer + 3),
  2, 'only committed adjustments record their actor and stock change'
);
select * from extensions.finish();
rollback;
