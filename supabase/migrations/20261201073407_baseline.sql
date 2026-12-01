-- Original supplied baseline. ONLY for an empty local database.
-- Existing installations must audit and reconcile migration history; never replay.
do $$ begin
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')) then
  raise exception 'BASELINE_REPLAY_REFUSED: audit existing schema and reconcile history first';
 end if;
end $$;
-- ============================================================
-- Supabase schema — Web bán linh kiện điện tử
-- Chạy trong Supabase Dashboard → SQL Editor (chạy 1 lần)
-- Quyết định 30/11/2026: tự build Next.js (App Router) + Supabase
-- Thay cho đề xuất cũ NestJS + Prisma + Docker tự host.
-- Frontend: Next.js — dùng Server Actions / Route Handlers + supabase-js.
-- Auth: Supabase Auth. Ảnh + datasheet: Supabase Storage.
-- Tìm kiếm gợi ý: pg_trgm (đủ ở quy mô vài trăm sản phẩm).
-- ============================================================

-- 1. Extensions
create extension if not exists pg_trgm;

-- 2. Danh mục đa cấp (cây: parent_id = null là danh mục gốc)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  slug text not null unique,
  name text not null,
  description text,
  image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists categories_parent_id_idx on public.categories(parent_id);

-- 3. Thương hiệu (mega-menu theo hãng như hshop.vn)
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  logo_url text,
  website_url text,
  created_at timestamptz not null default now()
);

-- 4. Sản phẩm
-- specs JSONB: {"dien_ap": "5V", "chuan_giao_tiep": "I2C", "dong_toi_da": "500mA", ...}
-- Lọc theo thông số kỹ thuật = truy vấn JSONB, không cần migration
-- khi thêm loại linh kiện mới.
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sku text not null unique,
  name text not null,
  brand_id uuid references public.brands(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  short_spec text, -- dòng thông số ngắn hiện trên thẻ, vd "DC: 5V"
  description text,
  specs jsonb not null default '{}'::jsonb,
  datasheet_url text, -- file PDF trong bucket "datasheets"
  warranty_months int not null default 0,
  is_genuine boolean not null default true,
  is_featured boolean not null default false,
  is_bestseller boolean not null default false,
  is_new boolean not null default false,
  -- Cột denormalize để query trang danh sách nhanh (xem mục 17):
  price_from numeric(12,0), -- giá thấp nhất trong các biến thể
  price_to numeric(12,0),   -- giá cao nhất trong các biến thể
  in_stock boolean not null default false,
  sold_count int not null default 0,
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  status text not null default 'active' check (status in ('active', 'hidden', 'draft')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_category_id_idx on public.products(category_id);
create index if not exists products_brand_id_idx on public.products(brand_id);
create index if not exists products_specs_gin_idx on public.products using gin (specs);
create index if not exists products_name_trgm_idx on public.products using gin (name gin_trgm_ops);
create index if not exists products_sku_trgm_idx on public.products using gin (sku gin_trgm_ops);
create index if not exists products_price_from_idx on public.products(price_from);
create index if not exists products_created_at_idx on public.products(created_at desc);

-- 4b. Định nghĩa thông số theo danh mục — để UI lọc biết mỗi danh mục
-- có những thông số nào (vd Arduino: chip, dien_ap, gpio; Cảm biến: ...),
-- thay vì phải quét toàn bộ products để đoán key trong specs JSONB.
create table if not exists public.spec_definitions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  key text not null,        -- key trong specs JSONB, vd "dien_ap"
  label text not null,      -- nhãn hiện trên UI, vd "Điện áp"
  data_type text not null default 'text' check (data_type in ('text', 'number', 'boolean')),
  unit text,                -- vd "V", "mA" — chỉ để hiển thị
  sort_order int not null default 0,
  unique (category_id, key)
);
create index if not exists spec_definitions_category_id_idx on public.spec_definitions(category_id);

-- 5. Biến thể (vd "SMD / CH340, kèm cáp" — giá hiển thị dạng khoảng)
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  sku text not null unique,
  price numeric(12,0) not null check (price >= 0),
  compare_at_price numeric(12,0), -- giá cũ gạch ngang
  stock int not null default 0 check (stock >= 0),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists product_variants_product_id_idx on public.product_variants(product_id);

-- 6. Giá theo số lượng (mua 10/50/100 giảm dần — cả 3 web mẫu đều chưa có)
create table if not exists public.price_tiers (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  min_qty int not null check (min_qty > 1),
  price numeric(12,0) not null check (price >= 0),
  unique (variant_id, min_qty)
);

-- 7. Ảnh sản phẩm (file trong bucket "product-images")
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_id_idx on public.product_images(product_id);

-- 8. Đơn hàng — khách mua được KHÔNG cần tài khoản (như MTU, hshop)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  lookup_code text not null unique, -- mã tra cứu công khai, vd "MTU-20261130-0042"
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  email text,
  address text not null,
  payment_method text not null check (payment_method in ('cod', 'bank_transfer', 'store')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  status text not null default 'new' check (status in ('new', 'confirmed', 'shipping', 'delivered', 'cancelled')),
  subtotal numeric(12,0) not null default 0,
  shipping_fee numeric(12,0) not null default 0,
  discount numeric(12,0) not null default 0,
  total numeric(12,0) not null default 0,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists orders_lookup_code_idx on public.orders(lookup_code);
create index if not exists orders_phone_idx on public.orders(phone);
create index if not exists orders_status_created_idx on public.orders(status, created_at desc);

-- 9. Chi tiết đơn hàng (snapshot tên + giá lúc mua, để sau này đổi giá không ảnh hưởng đơn cũ)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_name text,
  price numeric(12,0) not null,
  quantity int not null check (quantity > 0)
);
create index if not exists order_items_order_id_idx on public.order_items(order_id);

-- 10. Hồ sơ khách (Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  address text,
  created_at timestamptz not null default now()
);

-- 11. Yêu thích (như hshop.vn)
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- 12. Đánh giá sản phẩm (duyệt tay trước khi hiện)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text,
  is_approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reviews_product_id_idx on public.reviews(product_id);

-- 13. Bài viết: dự án / review sản phẩm / tin tức (nội dung kỹ thuật làm SEO — điểm mạnh nhất của hshop.vn)
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  type text not null check (type in ('project', 'review', 'news')),
  excerpt text,
  content text,
  cover_url text,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

-- 14. Mã giảm giá (giai đoạn 2)
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percent', 'fixed', 'freeship')),
  value numeric(12,0) not null default 0,
  min_order numeric(12,0) not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 15. Row Level Security
-- Nguyên tắc: catalogue đọc công khai; đơn hàng chỉ tạo mới
-- (không SELECT công khai — tra cứu qua hàm lookup_order bên dưới);
-- quản trị dùng service_role key (bypass RLS) trong admin.
-- ============================================================
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.price_tiers enable row level security;
alter table public.product_images enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.profiles enable row level security;
alter table public.favorites enable row level security;
alter table public.reviews enable row level security;
alter table public.articles enable row level security;
alter table public.coupons enable row level security;

-- Catalogue: ai cũng đọc được
create policy "catalogue public read" on public.categories for select using (true);
create policy "catalogue public read" on public.brands for select using (true);
create policy "catalogue public read" on public.products for select using (status = 'active');
create policy "catalogue public read" on public.product_variants for select using (true);
create policy "catalogue public read" on public.price_tiers for select using (true);
create policy "catalogue public read" on public.product_images for select using (true);
create policy "articles public read" on public.articles for select using (is_published = true);
create policy "coupons public read" on public.coupons for select using (is_active = true);

-- Checkout: khách (kể cả chưa đăng nhập) được tạo đơn + chi tiết đơn
create policy "checkout insert order" on public.orders for insert to anon, authenticated with check (true);
create policy "checkout insert order items" on public.order_items for insert to anon, authenticated with check (true);

-- Hồ sơ: chỉ xem/sửa của chính mình
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);

-- Yêu thích: chỉ của chính mình
create policy "own favorites" on public.favorites for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Đánh giá: ai cũng đọc được đánh giá đã duyệt; user đã đăng nhập được gửi
create policy "reviews public read" on public.reviews for select using (is_approved = true);
create policy "reviews insert" on public.reviews for insert to authenticated with check (auth.uid() = user_id);

-- Tra cứu đơn không cần đăng nhập: gọi hàm này thay vì SELECT trực tiếp.
-- Frontend: supabase.rpc('lookup_order', { p_code, p_phone })
create or replace function public.lookup_order(p_code text, p_phone text)
returns setof public.orders
language sql
security definer
set search_path = public
as $$
  select * from public.orders
  where lookup_code = p_code and phone = p_phone;
$$;

-- ============================================================
-- 16. Storage buckets (chạy 1 lần)
-- product-images: ảnh sản phẩm (public). datasheets: file PDF (public).
-- Policy đọc public cho 2 bucket này cần bật thêm trong
-- Dashboard → Storage → Policies (cho phép SELECT public).
-- ============================================================
insert into storage.buckets (id, name, public) values
  ('product-images', 'product-images', true),
  ('datasheets', 'datasheets', true)
on conflict (id) do nothing;

-- ============================================================
-- Ghi chú vận hành
-- - Trừ tồn kho khi đặt hàng: làm trong Next.js Server Action
--   (gọi rpc hoặc update có điều kiện stock >= quantity) — KHÔNG
--   trừ bằng client-side update trực tiếp.
-- - Nếu sau này có nhiều chi nhánh: thêm bảng warehouses + cột
--   warehouse_id vào product_variants (tồn kho theo kho).
-- - Tìm kiếm gợi ý: SELECT ... WHERE name % 'arduino' (pg_trgm)
--   + order by similarity, cache kết quả phổ biến bằng Redis/Upstash
--   nếu cần — ở quy mô vài trăm sản phẩm thì query trực tiếp là đủ.
-- ============================================================

-- Ví dụ seed nhanh (bỏ comment để thử):
-- insert into public.categories (slug, name) values ('arduino', 'Arduino / ESP8266 / ESP32');
-- insert into public.brands (slug, name) values ('arduino-cc', 'Arduino.cc');
-- insert into public.products (slug, sku, name, short_spec, specs, warranty_months)
-- values ('arduino-uno-r3-ch340', 'ARD-UNO-R3-CH340', 'Arduino Uno R3 ATmega328P CH340 SMD',
--         'DC: 5V', '{"dien_ap": "5V", "chip": "ATmega328P", "usb": "CH340", "gpio": 14}', 3);

-- ============================================================
-- 18. VÍ DỤ — lọc theo thông số (giải thích trong chat 30/11/2026)
-- Toàn bộ mục này là comment — bỏ dấu "--" từng dòng để chạy thử.
-- ============================================================
-- -- Định nghĩa bộ lọc cho danh mục Arduino / ESP32:
-- insert into public.spec_definitions (category_id, key, label, data_type, sort_order) values
--   ((select id from public.categories where slug = 'arduino'), 'chip', 'Chip', 'text', 1),
--   ((select id from public.categories where slug = 'arduino'), 'dien_ap', 'Điện áp', 'text', 2),
--   ((select id from public.categories where slug = 'arduino'), 'ket_noi', 'Kết nối', 'text', 3),
--   ((select id from public.categories where slug = 'arduino'), 'gpio', 'Số chân GPIO', 'number', 4);
--
-- -- Sản phẩm mẫu (thông số nhiều giá trị thì lưu dạng mảng):
-- -- ESP32 DevKit: {"chip": "ESP32", "dien_ap": "3.3V", "ket_noi": ["WiFi", "Bluetooth"], "gpio": 30}
-- -- Arduino Uno R3: {"chip": "ATmega328P", "dien_ap": "5V", "ket_noi": ["USB-B"], "gpio": 14}
--
-- -- Query khi khách chọn: Chip = ESP32, Điện áp = 3.3V, Kết nối = WiFi,
-- -- giá dưới 200.000₫, chỉ còn hàng, sắp xếp bán chạy:
-- -- select * from public.product_listings
-- -- where category_id = any(select category_descendant_ids(
-- --         (select id from public.categories where slug = 'arduino')))
-- --   and specs @> '{"chip": "ESP32"}'
-- --   and specs @> '{"dien_ap": "3.3V"}'
-- --   and specs @> '{"ket_noi": ["WiFi"]}'
-- --   and price_from < 200000
-- --   and in_stock
-- -- order by sold_count desc
-- -- limit 24;
--
-- -- Lưu ý: giá trị phải chuẩn hoá ("3.3V" chứ không phải "3.3 V" hay "3V3")
-- -- nếu không bộ lọc sẽ bỏ sót sản phẩm. Khi import dữ liệu từ Excel,
-- -- map giá trị về danh sách chuẩn của từng key trong spec_definitions.

-- ============================================================
-- 17. Query thuận lợi: hàm cây danh mục, trigger duy trì cột
-- denormalize, view product_listings (bổ sung 30/11/2026 sau
-- khi review lại khả năng query của schema)
-- ============================================================

-- 17a. Lấy tất cả id danh mục con (đệ quy) — dùng khi lọc sản phẩm
-- theo danh mục cha:
--   select * from products
--   where category_id = any(select category_descendant_ids('...'));
create or replace function public.category_descendant_ids(root_id uuid)
returns setof uuid
language sql
stable
as $$
  with recursive tree as (
    select id from public.categories where id = root_id
    union all
    select c.id from public.categories c join tree t on c.parent_id = t.id
  )
  select id from tree;
$$;

-- 17b. Tính lại các cột denormalize của 1 sản phẩm
-- (giá min/max, còn hàng, số lượng đã bán, điểm đánh giá trung bình)
create or replace function public.recompute_product_stats(p_id uuid)
returns void
language sql
as $$
  update public.products p
  set price_from = (select min(price) from public.product_variants where product_id = p_id),
      price_to   = (select max(price) from public.product_variants where product_id = p_id),
      in_stock   = exists (select 1 from public.product_variants where product_id = p_id and stock > 0),
      sold_count = (
        select coalesce(sum(oi.quantity), 0)
        from public.order_items oi
        join public.orders o on o.id = oi.order_id
        join public.product_variants v on v.id = oi.variant_id
        where v.product_id = p_id and o.status <> 'cancelled'
      ),
      rating_avg = (select coalesce(avg(rating), 0) from public.reviews where product_id = p_id and is_approved),
      rating_count = (select count(*) from public.reviews where product_id = p_id and is_approved)
  where p.id = p_id;
$$;

-- 17c. Trigger: biến thể thay đổi → tính lại giá / tồn kho
create or replace function public.on_variant_change()
returns trigger language plpgsql as $$
begin
  perform public.recompute_product_stats(coalesce(new.product_id, old.product_id));
  return coalesce(new, old);
end; $$;
drop trigger if exists product_variants_stats on public.product_variants;
create trigger product_variants_stats
  after insert or update or delete on public.product_variants
  for each row execute function public.on_variant_change();

-- 17d. Trigger: đánh giá thay đổi → tính lại rating
create or replace function public.on_review_change()
returns trigger language plpgsql as $$
begin
  perform public.recompute_product_stats(coalesce(new.product_id, old.product_id));
  return coalesce(new, old);
end; $$;
drop trigger if exists reviews_stats on public.reviews;
create trigger reviews_stats
  after insert or update or delete on public.reviews
  for each row execute function public.on_review_change();

-- 17e. Trigger: chi tiết đơn / trạng thái đơn thay đổi → tính lại sold_count
create or replace function public.on_order_item_change()
returns trigger language plpgsql as $$
declare pid uuid;
begin
  select product_id into pid from public.product_variants where id = coalesce(new.variant_id, old.variant_id);
  if pid is not null then perform public.recompute_product_stats(pid); end if;
  return coalesce(new, old);
end; $$;
drop trigger if exists order_items_stats on public.order_items;
create trigger order_items_stats
  after insert or update or delete on public.order_items
  for each row execute function public.on_order_item_change();

create or replace function public.on_order_status_change()
returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    perform public.recompute_product_stats(v.product_id)
    from public.order_items oi
    join public.product_variants v on v.id = oi.variant_id
    where oi.order_id = new.id;
  end if;
  return new;
end; $$;
drop trigger if exists orders_status_stats on public.orders;
create trigger orders_status_stats
  after update of status on public.orders
  for each row execute function public.on_order_status_change();

-- 17f. Tự cập nhật updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end; $$;
drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- 17g. RLS cho spec_definitions (đọc công khai)
alter table public.spec_definitions enable row level security;
create policy "spec definitions public read" on public.spec_definitions for select using (true);

-- 17h. View cho trang danh sách: 1 query lấy đủ dữ liệu thẻ sản phẩm
-- (security_invoker để view vẫn tôn trọng RLS của bảng products)
create or replace view public.product_listings
with (security_invoker = true) as
select p.*, b.name as brand_name, b.slug as brand_slug,
       c.name as category_name, c.slug as category_slug
from public.products p
left join public.brands b on b.id = p.brand_id
left join public.categories c on c.id = p.category_id;
