# Môi trường Supabase và migration

Cập nhật ngày 13/12/2026. Local Next.js dùng một project Supabase Cloud dev riêng; staging dùng project đang deploy. Không cần Supabase local/Docker để chạy ứng dụng, migrate, tạo types hay chạy các kiểm thử Cloud bên dưới.

| Môi trường | Supabase project | Cấu hình | Giá trị `MACHMO_ENV` |
| --- | --- | --- | --- |
| Máy local (`next dev`) | `pdmmvycduisakgnfdqhk` | `.env.local` | `dev` |
| Staging trên Vercel | `sumcrmxjwtsukqdsiaoy` | Vercel Environment Variables; `.env.vercel.staging` để import runtime, `.env.staging` cho operator | `staging` |
| GitHub Actions khi push `main` | `sumcrmxjwtsukqdsiaoy` | Secret `STAGING_SUPABASE_DATABASE_URL`; project ref được cố định trong workflow | `staging` |

`NODE_ENV` mô tả tiến trình Next.js; `MACHMO_ENV` chọn chính sách dữ liệu. Vercel có thể gọi deployment là Production trong khi ứng dụng vẫn dùng `MACHMO_ENV=staging`. Chưa có Supabase production riêng trong cấu hình này.

## Chạy trên máy local

```sh
npm ci
# Điền credentials dev trong .env.local theo .env.example
npm run db:status
npm run db:plan
npm run db:migrate
npm run dev
```

Cài Supabase CLI **2.121.0** cho các lệnh database. CI pin cùng phiên bản; CLI v3 thay đổi hành vi chọn target và yêu cầu xác nhận hosted, nên cần kiểm tra trước khi nâng cấp. Migration luôn dùng `--db-url` rõ ràng, không phụ thuộc project đã link trong `supabase/.temp`.

Profile local cần:

```dotenv
MACHMO_ENV=dev
NEXT_PUBLIC_CATALOG_SOURCE=database
NEXT_PUBLIC_SUPABASE_URL=https://pdmmvycduisakgnfdqhk.supabase.co
SUPABASE_EXPECTED_PROJECT_REF=pdmmvycduisakgnfdqhk
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key-dev>
SUPABASE_SERVICE_ROLE_KEY=<server-key-dev>
MACHMO_SITE_ORIGIN=http://localhost:3000
MACHMO_LOCAL_DEVELOPMENT=true
MACHMO_TRUSTED_IP_HEADER=
MACHMO_GUEST_SIGNING_KEY=<64-characters-or-more>
SUPABASE_DATABASE_URL=postgresql://postgres.pdmmvycduisakgnfdqhk:<percent-encoded-password>@<session-pooler-host>:5432/postgres
```

`SUPABASE_DATABASE_URL` chỉ cần cho công cụ trên workstation/CI, không đưa vào Vercel runtime. Lấy **Session pooler** port 5432 trong Dashboard → Connect nếu máy/runner không có IPv6; direct connection `db.<ref>.supabase.co:5432` cũng được chấp nhận. Percent-encode password (ví dụ `#` → `%23`); không thêm query options vì helper tự cấu hình TLS với CA và xác minh hostname. Transaction pooler port 6543 bị từ chối cho migration.

Chỉ bật cookie HTTP local khi chạy development, ngoài Vercel, opt-in `MACHMO_LOCAL_DEVELOPMENT=true` và origin loopback HTTP. Đổi cổng thì đổi `MACHMO_SITE_ORIGIN` cùng cổng. Staging hosted vẫn dùng HTTPS, cookie Secure và trusted proxy header.

## Chọn profile cho công cụ database

`scripts/database/cloud.mjs` mặc định đọc **chỉ `.env.local`**, sau đó nhận override từ process environment. Công cụ không ghép `.env` staging vào profile dev. Dùng `MACHMO_ENV_FILE` khi thao tác staging:

```sh
# Dev
npm run db:plan
npm run db:migrate
npm run db:types
npm run db:audit

# Staging, chọn đầy đủ một profile riêng
MACHMO_ENV_FILE=.env.staging npm run db:plan
MACHMO_ENV_FILE=.env.staging npm run db:status
```

API URL, expected project ref và SQL host/user phải cùng project. Migration/seed/test mặc định chỉ chấp nhận dev hoặc staging. Các file chứa credentials đều bị Git ignore. `.env.staging` không được Next.js dev tự nạp; `.env` cũ đã bỏ cấu hình staging để tránh fallback ngoài ý muốn.

## Thêm migration

```sh
supabase migration new describe_the_change
# Viết và review SQL trong file vừa tạo ở supabase/migrations/
npm run db:plan
npm run db:migrate
npm run db:types
npm run test:db:pgtap
npm test
npm run typecheck
npm run lint
npm run build
```

Commit migration cùng thay đổi ứng dụng/types. Giữ các migration đã áp dụng; sửa schema bằng migration mới. `db:plan` chỉ liệt kê migration pending, **không thực thi DDL thử**. `db:migrate` dùng migration history chuẩn của Supabase và bỏ qua các version đã có. Không reset remote, không replay baseline trên database đã có schema, không dùng `--include-all` để bỏ qua history lệch. CI không seed catalog hoặc copy dữ liệu.

Ưu tiên schema additive tương thích ứng dụng đang chạy. Vercel Git deployment là pipeline độc lập và có thể chạy đồng thời GitHub Actions; workflow này chưa buộc Vercel chờ migration. Với thay đổi bắt buộc schema mới, chờ workflow database thành công rồi deploy ứng dụng, hoặc triển khai theo nhiều bước tương thích ngược.

## CI/CD staging

Workflow: [database-migrations.yml](../.github/workflows/database-migrations.yml).

Mỗi push `main` hoặc lần chạy thủ công thực hiện `npm ci` → unit tests → CLI 2.121.0 → dry-run → apply pending migrations → đọc history. Concurrency tuần tự, không hủy một migration đang chạy khi có push mới. Project staging được ghi cố định trong workflow và được helper đối chiếu với SQL URL; dev không nằm trong target tự động.

Repo `phuquiivo03/ultra-e-commerce-web` đã được cấu hình GitHub Actions secret `STAGING_SUPABASE_DATABASE_URL` từ kết nối staging hiện có. Không cần Supabase access token vì pipeline dùng SQL connection trực tiếp với verified TLS. Khi đổi password, cập nhật secret và `.env.staging`:

```sh
# gh sẽ hỏi giá trị bí mật; không đưa URL vào lịch sử shell
gh secret set STAGING_SUPABASE_DATABASE_URL --repo phuquiivo03/ultra-e-commerce-web
```

Workflow bắt đầu chạy sau khi file được commit/push lên `main`. Kiểm tra tab Actions → **Database migrations (staging)**. Lỗi migration làm job thất bại và giữ version chưa hoàn tất để operator kiểm tra; không tự repair history hoặc rollback dữ liệu.

## Khởi tạo dữ liệu và tài khoản

Project dev đã nhận đủ 27 migration của staging cùng snapshot catalog ngày 13/12/2026: 1 category, 1 brand, 8 spec definitions, 4 products, 8 variants, 4 price tiers, 8 image links và 2 shipping methods. Có 2 sản phẩm active, 2 hidden. Tám ảnh được copy vào Storage dev và URL được đổi sang project dev; dữ liệu SQL và file đã được đối chiếu SHA-256. Các bảng nghiệp vụ khác được tạo bởi migration.

Không sao chép tài khoản, phiên đăng nhập hoặc role assignments từ staging. Google provider đã bật trên dev. Đăng nhập Google lần đầu để tạo user của project dev, rồi bootstrap admin cho **email/UUID được chọn**:

```sh
npm run db:bootstrap-admin -- '<email-hoặc-Auth-UUID>'
npm run db:admin:verify -- '<email-hoặc-Auth-UUID>'
```

Trong Supabase Auth → URL Configuration, cho phép `http://localhost:3000/auth/callback` (và origin/cổng thực tế đang dùng). Google Cloud OAuth redirect URI của dev phải là `https://pdmmvycduisakgnfdqhk.supabase.co/auth/v1/callback`. Full Google consent cần chủ tài khoản thực hiện trên trình duyệt.

Script `scripts/copy-staging-catalog.mjs --source-env=.env.staging` chỉ lập plan; thêm `--apply` mới copy vào target dev **đang rỗng**. Sau lần bootstrap này, script từ chối target đã có catalog. Staging được đọc trong transaction read-only; Auth/order/customer data không nằm trong dữ liệu copy. Báo cáo: `artifacts/database/dev-catalog-{plan,apply}.json`.

`npm run db:seed` vẫn có chế độ report và `--apply` cho fixtures từ mã nguồn; hiện tại không cần seed vì đã copy catalog staging. Seed giữ guard sở hữu, không ghi đè record ngoài seed và không phục hồi tồn kho đã bán. Chỉ dùng `--staging-authorized` khi chủ động seed một staging được chọn.

## Kiểm thử Cloud

```sh
npm run test:db:pgtap
npm run test:rbac:sql
node scripts/test-admin-product-editor-db.mjs
node scripts/test-product-tags-db.mjs
node scripts/test-product-discount-db.mjs
npm run test:rbac:http

# Terminal 1: app smoke server
MACHMO_SITE_ORIGIN=http://127.0.0.1:3130 npm run dev -- --port 3130
# Terminal 2: catalog, checkout, VietQR, sourcing và private Storage
npm run test:cloud:browser
```

Chạy các SQL suite tuần tự vì catalog có mutex để bảo vệ đồng thời. pgTAP và các regression SQL trên rollback fixture; RBAC HTTP tạo user/product tạm và dọn trong `finally`. Các harness legacy `test:db`, `test:orders:db`, `test:sourcing:db`, `test:auth:http`, `test:supabase:browser` và PostgreSQL 15 dùng loopback DB cô lập, không thuộc quy trình chạy Cloud và vẫn giữ guard để tránh chạy nhầm remote.

## Kết quả xác minh ngày 13/12/2026

- 27 migration trên dev và staging; apply lại staging không có migration pending.
- 123 unit tests, 40 pgTAP security checks, 19 RBAC SQL checks và 8 RBAC HTTP checks đạt. SQL regression product editor, tags và percentage discount đạt, fixture rollback.
- 9 smoke checks qua Next.js/Cloud dev đạt: catalog/PDP, ảnh qua Next image optimizer, mobile, Google authorization redirect, guest/origin, COD, VietQR, sourcing kèm private image và browser runtime. Dữ liệu thử được dọn.
- Typecheck/build đạt; ESLint có 14 warning đã có ở UI, không có error. Supabase security advisor không có warning/error.
- Không thực hiện Google consent/callback bằng tài khoản người dùng; provider/authorization redirect đã được kiểm chứng. Harness sourcing cũ dừng ở nút slideshow `Phát trình chiếu` đã không còn trong UI; smoke sourcing trực tiếp đã kiểm tra API và Storage thực tế thành công.

Evidence: `artifacts/database/cloud-dev-browser.json`, `cloud-dev-rbac-{sql,http}.json`, `cloud-dev-schema-parity.json`, `dev-catalog-{plan,apply}.json`. Đối chiếu schema loại trừ helper event-trigger `public.rls_auto_enable()` do Supabase tạo trên project staging cũ; tất cả bảng ứng dụng đã bật RLS rõ ràng qua migration. Không đồng bộ dữ liệu dev với các thao tác staging sau thời điểm snapshot.
