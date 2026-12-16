alter table public.profiles
  add column province_code integer,
  add column ward_code integer,
  add constraint profiles_delivery_location_check check (
    (province_code is null and ward_code is null)
    or (province_code is not null and ward_code is not null and province_code > 0 and ward_code > 0)
  );

grant insert(province_code, ward_code), update(province_code, ward_code)
on public.profiles to authenticated;
