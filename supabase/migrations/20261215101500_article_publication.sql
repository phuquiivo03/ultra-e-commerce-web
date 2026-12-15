begin;

grant update (is_published, published_at) on public.articles to service_role;

notify pgrst, 'reload schema';
commit;
