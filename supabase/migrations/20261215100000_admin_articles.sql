begin;

alter table public.articles
  add column content_html text,
  add column updated_at timestamptz not null default now();

create function private.touch_article_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

create trigger article_updated_at before update on public.articles
for each row execute function private.touch_article_updated_at();

revoke all on function private.touch_article_updated_at() from public, anon, authenticated, service_role;

grant select on public.articles to service_role;
grant insert (id, slug, title, type, excerpt, content, content_html, cover_url),
      update (slug, title, type, excerpt, content, content_html, cover_url)
on public.articles to service_role;

insert into public.permissions(name, description)
values ('articles.manage', 'Soạn và chỉnh sửa bài viết') on conflict do nothing;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.name = 'admin' and p.name = 'articles.manage' on conflict do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-covers', 'article-covers', true, 4194304, array['image/webp']);

create policy article_covers_storage_fence on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'article-covers') with check (bucket_id <> 'article-covers');

notify pgrst, 'reload schema';
commit;
