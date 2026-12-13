# Local Next.js với Supabase Cloud dev riêng

Cập nhật 13/12/2026: `.env.local` dùng project **`pdmmvycduisakgnfdqhk`**, `MACHMO_ENV=dev`. Staging deploy vẫn dùng **`sumcrmxjwtsukqdsiaoy`**. Local đã ngừng dùng chung staging và không cần Supabase local/Docker.

Hướng dẫn đầy đủ về profile, migration, Google OAuth, bootstrap admin và CI/CD: [database-environments.md](database-environments.md).

```sh
npm ci
npm run db:status
npm run dev
```

Mở `http://localhost:3000`. `npm run dev` bind `127.0.0.1`. Thao tác catalog, đơn hàng, tồn kho và sourcing chỉ ghi vào project dev. Ảnh catalog đã nằm trong Storage dev; không phụ thuộc ảnh staging.

Các giá trị local:

```dotenv
MACHMO_ENV=dev
NEXT_PUBLIC_CATALOG_SOURCE=database
NEXT_PUBLIC_SUPABASE_URL=https://pdmmvycduisakgnfdqhk.supabase.co
SUPABASE_EXPECTED_PROJECT_REF=pdmmvycduisakgnfdqhk
MACHMO_SITE_ORIGIN=http://localhost:3000
MACHMO_LOCAL_DEVELOPMENT=true
MACHMO_TRUSTED_IP_HEADER=
```

Điền publishable/server keys và SQL connection cùng project trong `.env.local`, theo `.env.example`. Công cụ database mặc định chỉ đọc profile này; staging operator dùng `MACHMO_ENV_FILE=.env.staging`. Không copy `.env.staging` vào `.env.local` hoặc Vercel runtime.

Chính sách HTTP local chỉ bật với `NODE_ENV=development`, `MACHMO_ENV=dev` (hoặc staging được opt-in), ngoài Vercel và origin HTTP loopback. Cookie guest là HttpOnly `machmo_guest`; không tin forwarded IP do client gửi. Origin khác protocol/cổng bị từ chối. Khi đổi cổng dev, đổi `MACHMO_SITE_ORIGIN` tương ứng. Production build và Vercel vẫn yêu cầu HTTPS/trusted proxy, dùng Secure `__Host-machmo_guest`; cờ local không nới chính sách đó.

Google OAuth dùng identity riêng của project dev. Đăng nhập một lần rồi cấp admin cho email/UUID cụ thể qua `npm run db:bootstrap-admin -- '<email-hoặc-UUID>'`. Không tự sao chép tài khoản/quyền staging.

Tài liệu và artifacts `local-staging-*` từ 01/12/2026 ghi lại cấu hình dùng chung staging trước đây; không còn là hướng dẫn chạy hiện tại. Các container/volume cũ không được dùng hoặc reset bởi cấu hình mới. Harness PostgreSQL cô lập còn trong repo phục vụ regression legacy, không phải database local của ứng dụng.
