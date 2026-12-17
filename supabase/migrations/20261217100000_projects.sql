begin;

create table public.projects (
  like public.articles including defaults including indexes,
  constraint projects_type_check check (type in (
    'dien-tu-vien-thong-nhung',
    'dien-tu-vien-thong-chuyen-nganh',
    'dien-tu-vien-thong-tot-nghiep-tong-hop',
    'dieu-khien-tu-dong-hoa-nhung',
    'dieu-khien-tu-dong-hoa-chuyen-nganh',
    'dieu-khien-tu-dong-hoa-tot-nghiep-tong-hop'
  ))
);

alter table public.projects enable row level security;

create policy projects_public_read on public.projects
for select to anon, authenticated using (is_published);

create policy projects_read_fence on public.projects
as restrictive for select to anon, authenticated using (is_published);

revoke all on public.projects from public, anon, authenticated, service_role;
grant select on public.projects to anon, authenticated, service_role;
grant insert (id, slug, title, type, excerpt, content, content_html, cover_url),
      update (slug, title, type, excerpt, content, content_html, cover_url, is_published, published_at)
on public.projects to service_role;

create trigger project_updated_at before update on public.projects
for each row execute function private.touch_article_updated_at();

notify pgrst, 'reload schema';
commit;
