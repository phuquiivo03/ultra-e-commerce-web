begin;

insert into public.permissions (name, description)
values ('employees.manage', 'Quản lý thông tin liên hệ và trạng thái nhân viên');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r cross join public.permissions p
where r.name = 'admin' and p.name = 'employees.manage';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-contacts', 'employee-contacts', false, 2048, array['application/json']);

create policy employee_contacts_storage_fence on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'employee-contacts')
with check (bucket_id <> 'employee-contacts');

commit;
