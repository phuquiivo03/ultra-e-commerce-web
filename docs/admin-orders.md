# P0 quản lý đơn hàng

> Môi trường hiện tại (13/12/2026): local dùng Supabase Cloud dev riêng; staging vẫn là project deploy. Chọn profile, migration và CI/CD theo [database-environments.md](database-environments.md). Các harness loopback bên dưới chỉ dành cho regression cô lập.


Phần P1 được mô tả tại [admin-orders-p1.md](admin-orders-p1.md): packing, picking, bulk, vận đơn thủ công, in/XLSX và email outbox. Báo cáo dưới đây giữ kết quả P0; dùng báo cáo P1 để xem trạng thái và lệnh kiểm chứng hiện tại.

Ngày kiểm chứng: 05/12/2026. Đã triển khai migration chi tiết đơn hàng và OMS lên Supabase staging được cấu hình; role `admin` đã được xác minh có đủ quyền quản lý đơn hàng.

## Phạm vi và kiến trúc được tái sử dụng

- Giữ Google OAuth/Supabase Auth, client SSR theo yêu cầu, `getUser()`, `requirePermission`, RBAC `roles`, `permissions`, `role_permissions`, `user_roles` và `has_permission()` kiểm tra dữ liệu hiện hành.
- Dùng Admin layout, sidebar, lớp CSS, biểu tượng, định dạng tiền và ảnh đơn hàng hiện có. Không đổi token màu toàn cục, font hoặc thương hiệu.
- Checkout `create_order` tiếp tục xác minh giá, chụp thông tin sản phẩm, trừ kho và xử lý idempotency như trước. Trigger mới chụp ảnh và ghi sự kiện tạo đơn trong cùng giao dịch.
- `cancel_order` giữ nguyên chữ ký và kiểm tra chủ sở hữu/session/proof. Khách và nhân viên dùng chung `private.cancel_order_core`; không có cơ chế hoàn kho độc lập trên frontend.
- Giữ tra cứu khách vãng lai an toàn, lịch sử khách hàng, cart và luồng email xác nhận. Chỉ mở rộng thành phần trạng thái của khách để hỗ trợ `packing` và các mốc thực tế.

## Chức năng mới

- `/admin/orders`: thống kê thực tế, tab trạng thái và số lượng, tìm kiếm riêng tư, lọc thanh toán/vận chuyển/ngày, sắp xếp, chip, phân trang 20/50/100, làm mới, sao chép mã và bước xử lý tiếp theo.
- `/admin/orders/[id]`: snapshot đơn và sản phẩm, tổng tiền lưu sẵn, timeline, dữ liệu khách/nhận hàng, thanh toán, ghi chú nội bộ và lịch sử phân trang.
- `/api/admin/orders`: POST cho tìm kiếm, lịch sử và thao tác; kiểm tra origin, JSON, kích thước body, đăng nhập, quyền, UUID, phiên bản và payload. Phản hồi `private, no-store`.
- Xác nhận chuyển khoản/COD, lý do hủy bắt buộc, hộp thoại xác nhận, chống gửi lặp, phản hồi tiếng Việt, xử lý xung đột và tải lại dữ liệu.
- Sidebar và trang vào `/admin` hỗ trợ nhân viên chỉ quản lý đơn hàng. Mọi quyền vẫn được kiểm tra lại phía server và SQL.

## Thay đổi cơ sở dữ liệu

Migration: `supabase/migrations/20261205064231_admin_order_management.sql`, phụ thuộc toàn bộ chuỗi migration hiện có tới `20261204120000_authorized_order_details.sql`.

- Mở rộng constraint trạng thái với `packing`; thêm `confirmed_at`, `packing_at`, `shipped_at`, `delivered_at`, `cancelled_at`, `cancellation_reason`, `cancelled_by`, `updated_at`, `version` vào `orders`.
- Các mốc lịch sử vẫn NULL; không suy diễn thời gian hoặc đổi trạng thái cũ. `updated_at` cũng NULL cho dữ liệu chưa được xử lý bằng OMS.
- Thêm `image_snapshot` vào `order_items`, chụp ảnh cho lần mua mới; fallback ảnh catalog cho đơn cũ. Giá/tên/SKU/biến thể/số lượng lấy từ snapshot, không lấy giá hiện tại.
- Thêm `order_notes`, `order_activity_logs`, `order_payment_confirmations`. FK đơn hàng RESTRICT giữ lịch sử; FK nhân viên SET NULL giữ tên snapshot khi tài khoản bị xóa. Khách không có quyền đọc trực tiếp các bảng này.
- Xác nhận thanh toán có UNIQUE `order_id`, UNIQUE có điều kiện trên scope và mã giao dịch, số tiền không âm. Mã chuyển khoản chuẩn hóa chữ hoa và bỏ khoảng trắng, chỉ chấp nhận chữ/số/`. _ / -`.
- Thêm chỉ mục ngày/ID, tổng tiền/ID, thanh toán/ngày, thời điểm giao thực tế, lịch sử/đơn hàng và FK. Giữ chỉ mục trạng thái/ngày, phone, lookup code, shipping và items hiện có.
- RPC public SECURITY INVOKER: `admin_order_list`, `admin_order_detail`, `admin_order_history`, `admin_mutate_order`.
- Helper SECURITY DEFINER ở schema `private`, `search_path=''`, tên đối tượng đầy đủ và kiểm tra `auth.uid()`/RBAC. Chỉ cấp EXECUTE helper cần cho wrapper; không cấp helper hủy lõi hoặc bảng nội bộ cho browser/service role.
- `admin_order_list` dùng SQL tĩnh và tìm chuỗi literal bằng `position()`, không dựng SQL/filter expression từ input. Kết quả gồm trang dữ liệu, tổng, tab và thống kê trong cùng snapshot câu lệnh.

## Ma trận chuyển trạng thái

| Từ                            | Thao tác            | Đến         | Điều kiện                                                                 |
| ----------------------------- | ------------------- | ----------- | ------------------------------------------------------------------------- |
| `new`                         | Xác nhận            | `confirmed` | Đã trừ kho; chuyển khoản phải đã thanh toán; COD có thể chưa thanh toán   |
| `confirmed`                   | Bắt đầu đóng gói    | `packing`   | Đúng thứ tự, đủ quyền, tồn kho hợp lệ                                     |
| `packing`                     | Bàn giao vận chuyển | `shipping`  | Xác nhận thủ công, chuyển khoản đã thanh toán                             |
| `shipping`                    | Xác nhận đã giao    | `delivered` | Ghi thời gian thực; không tự xác nhận tiền COD                            |
| `new`, `confirmed`, `packing` | Nhân viên hủy       | `cancelled` | Chưa thanh toán, kho `deducted`, lý do bắt buộc, biến thể còn để hoàn kho |
| `new`, `confirmed`            | Khách hủy           | `cancelled` | Quyền chủ sở hữu/session/proof và các điều kiện kho/thanh toán như cũ     |

`delivered` và `cancelled` là trạng thái kết thúc. Không bỏ bước hoặc lùi trạng thái. Đơn `inventory_status=legacy` hoặc phương thức `store` chỉ đọc; cần đối soát ngoài quy trình P0 trước khi xử lý. Đơn đã thanh toán không được hủy vì chưa có hoàn tiền.

## Ma trận quyền

Mọi thao tác yêu cầu `admin.access` và `orders.read`. `orders.read` bao gồm dữ liệu liên hệ lịch sử phục vụ xử lý đơn; không có module khách hàng mới.

| Quyền                   | Admin | order_manager | Các vai trò cũ khác |
| ----------------------- | ----- | ------------- | ------------------- |
| `orders.read`           | Có    | Có            | Không tự cấp        |
| `orders.confirm`        | Có    | Có            | Không tự cấp        |
| `orders.pack`           | Có    | Có            | Không tự cấp        |
| `orders.ship`           | Có    | Có            | Không tự cấp        |
| `orders.complete`       | Có    | Có            | Không tự cấp        |
| `orders.cancel`         | Có    | Không         | Không tự cấp        |
| `orders.payment.manage` | Có    | Không         | Không tự cấp        |
| `orders.notes.read`     | Có    | Có            | Không tự cấp        |
| `orders.notes.manage`   | Có    | Có            | Không tự cấp        |
| `orders.activity.read`  | Có    | Có            | Không tự cấp        |

Migration seed idempotent các quyền và role mới, cấp quyền OMS cho role admin hiện có. Không thay đổi user role assignments. Việc gán `order_manager` thực hiện theo quy trình operator RBAC của `docs/rbac.md`; UUID tài khoản phải được kiểm tra trước khi gán.

## Bảo mật và tính nhất quán

- UI chỉ hiển thị quyền; SQL là thẩm quyền cuối cùng. Actor ID lấy từ `auth.uid()`, tên lấy từ hồ sơ hoặc nhãn nhân viên, không từ payload. Quyền được đọc từ bảng hiện hành; không dựa vào user metadata hoặc role claim JWT.
- Không thêm quyền UPDATE rộng cho orders. Giữ nguyên RLS ownership/fence của khách, giới hạn cột và RPC khách chỉ dành cho trusted server. Bảng OMS mới RLS + restrictive deny + thu hồi grant; frontend không có secret/service key.
- Từ khóa tên/phone/email/mã đơn đi trong POST body, không lưu URL/storage, không ghi log. URL chỉ chứa filter whitelist. Tìm kiếm riêng tư được xóa khi tải mới hoặc rời trang; bộ lọc URL được giữ khi vào chi tiết rồi quay lại.
- Nội bộ và metadata quản trị không xuất hiện trong DTO khách, email hoặc REST bảng. Ghi chú xác minh thanh toán chỉ gửi cho người có `orders.notes.read`. Ghi chú render plain text và append-only.
- Mọi mutation dùng catalog advisory lock có sẵn, sau đó khóa dòng đơn, đọc lại state, kiểm tra version và quyền, cập nhật và ghi event trong một transaction. Thứ tự khóa thống nhất với checkout/catalog/stat triggers giúp tránh deadlock. Đây là lựa chọn bảo toàn cơ chế khóa hiện có; các thao tác có thể xếp hàng qua mutex catalog.
- Chỉ cancellation core hoàn kho. Kiểm tra `deducted`, biến thể, khóa product/variant theo ID và đổi `restored` cùng transaction. Gửi lặp không hoàn kho hai lần; lỗi event gây rollback cả tồn kho.
- Chuyển khoản phải xác nhận tiền thực nhận bằng đúng `orders.total`; server không dùng expected amount của client. Scope nhận tiền cố định `store_bank_transfer` tương ứng một tài khoản nhận tiền hiện có; client không được chọn scope để lách UNIQUE. Thêm nhiều tài khoản ngân hàng cần mở rộng cấu hình scope trước khi sử dụng.
- COD chỉ xác nhận sau `delivered`, có nhập số tiền và checkbox xác minh. Không đồng nhất với tiền hãng vận chuyển chuyển về. Xác nhận thanh toán, event và payment status commit cùng nhau; không sửa tổng đơn.
- Version tăng cho cả note/payment/status/cancel; kết quả request cũ không thể ghi đè state mới. Retry một request đã commit nhận conflict/đã thanh toán; nhân viên tải lại để xem bản ghi hiện hành.
- Thống kê tính trên toàn bộ đơn theo nửa khoảng ngày `[00:00, 00:00 ngày sau)` ở `Asia/Ho_Chi_Minh`. Tab bỏ filter status hiện chọn nhưng giữ tìm kiếm và các filter khác. Thẻ thống kê áp dụng filter tương ứng và xóa filter trước đó.
- Đã giao hôm nay dùng `delivered_at`, không dùng ngày tạo. Nếu còn đơn giao lịch sử thiếu mốc, thẻ hiển thị `—`; filter giao hôm nay vẫn chỉ trả dữ liệu có mốc thực tế.

## Kết quả kiểm chứng thực tế

| Kiểm tra                                           | Kết quả                                                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Toàn bộ 18 migrations trên PostgreSQL 17.12 cô lập | Thành công, bao gồm migration OMS phiên bản cuối                                           |
| `npm run typecheck`                                | Đạt                                                                                        |
| `npm run lint`                                     | 0 lỗi, 3 cảnh báo có sẵn ở homepage/product preview/product table                          |
| `npm run build`                                    | Đạt; có `/admin/orders`, `/admin/orders/[id]`, `/api/admin/orders`                         |
| `npm run test:orders:db`                           | 36 checks đạt; có 6 tình huống đồng thời                                                   |
| Bộ DB checkout/catalog hiện có                     | 18 checks đạt, gồm chống oversell, checkout idempotency, ownership, hoàn kho và deadlock   |
| `npm run test:orders:admin:browser`                | 10 nhóm UI/HTTP đạt; dùng RPC Postgres thật                                                |
| `npm test`                                         | 74/75 đạt; gồm 7 kiểm thử migration planner mới, còn một lỗi email sender có sẵn ở HEAD    |
| Supabase advisors trên DB cô lập                   | Không có ERROR; 7 WARN RLS initplan từ policy cũ, không có vấn đề OMS mới                  |
| EXPLAIN                                            | Đã lưu kế hoạch truy vấn chỉ mục trên DB cô lập sau cleanup; không đại diện tải production |
| Rehearsal staging `npm run db:orders:plan`         | Đạt; cả migration chi tiết đơn hàng và OMS được chạy thử rồi rollback trước khi áp dụng    |

Lỗi email hiện có: `tests/email.test.mjs` mong fallback `VOLT Store <onboarding@resend.dev>`, trong khi `src/lib/email/send-email.ts` ở HEAD dùng `VOLT Store <noreply@devqsaur.click>`. Luồng gửi, template và cấu hình email không bị đổi trong công việc này. Các bài email còn lại đạt, gồm snapshot/escaping/idempotency/lỗi nhà cung cấp.

Harness DB dựng các schema/role Auth/Storage tối thiểu và dùng PostgreSQL 17 thật. Harness browser dùng component và POST handler thật, RPC thật nhưng thay transport phiên đăng nhập, Next navigation/link/image để chạy cô lập. Đã kiểm tra viewport 1440/900/375, tên/mã/địa chỉ dài, tab/thống kê/filter/search/sort/page, empty/error, conflict, thanh toán/hủy/note và quyền read-only; axe WCAG A/AA cho list và detail không có vi phạm. Không thay auth trong mã ứng dụng. Đã kiểm chứng RPC danh sách/chi tiết trên staging với role `authenticated` và danh tính admin hiện có qua SQL, cùng kiểm tra PostgREST thực tế từ chối anonymous đọc đơn, mutation và đọc bảng ghi chú. Chưa kiểm chứng hosted Google OAuth hoặc toàn bộ Next SSR với phiên Supabase thật; kiểm tra danh tính qua SQL không thay thế việc đó. pgTAP không chạy trên harness tối thiểu.

Báo cáo staging mới: `artifacts/database/order-migration-plan.json`, `order-migration-apply.json`, `order-staging-verification.json`, `order-staging-advisors.json`. Báo cáo kiểm thử cục bộ: `artifacts/database/admin-orders.json`, `integration-pg17.json`, `order-advisors.json`, `order-explain.json`, `artifacts/admin-orders/results.json`; ảnh list/detail theo viewport trong `artifacts/admin-orders/`. Fixture chỉ tạo ở loopback DB cô lập và được dọn theo UUID cụ thể; không tạo đơn giả trên production.

## Cách chạy và triển khai

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

Nếu Supabase local đầy đủ đang chạy và đã áp dụng migration, dùng DB loopback 56322. Không reset DB đang có dữ liệu:

```sh
supabase migration up --local
npm run db:types
npm run test:orders:db
npm run test:db
npm run test:orders:admin:browser
npm run dev
```

Fallback không cần Docker, yêu cầu PostgreSQL 17 đã cài. `MACHMO_PG_BIN` có thể trỏ thư mục binary khác; mặc định Homebrew Apple Silicon `/opt/homebrew/opt/postgresql@17/bin`. Harness tạo cluster mới trong thư mục tạm và chỉ nghe loopback 56332; không đăng ký service hệ thống:

```sh
npm run db:orders:setup-test
MACHMO_TEST_DATABASE_URL='postgresql://postgres@127.0.0.1:56332/postgres' npm run test:orders:db
MACHMO_TEST_DATABASE_URL='postgresql://postgres@127.0.0.1:56332/postgres' MACHMO_TEST_SKIP_PGTAP=1 npm run test:db
MACHMO_TEST_DATABASE_URL='postgresql://postgres@127.0.0.1:56332/postgres' npm run test:orders:admin:browser
supabase gen types --db-url 'postgresql://postgres@127.0.0.1:56332/postgres?sslmode=disable' --lang typescript --schema public > /tmp/order-types.ts
supabase db advisors --db-url 'postgresql://postgres@127.0.0.1:56332/postgres?sslmode=disable' --type all --level warn --fail-on error
npm run db:orders:stop-test
```

Types trong repo được tạo bằng Supabase CLI từ DB Postgres cô lập chứa toàn bộ migrations. Không copy `/tmp/order-types.ts` nếu lệnh generation thất bại. CLI v2.121.0 đã dùng trong phiên này. `esbuild` là devDependency được pin để bundle harness; không nằm trong runtime ứng dụng.

Staging dùng `.env`/`.env.local` và helper TLS/project guard có sẵn; `.env.local` ghi đè `.env`, còn `process.env` được ưu tiên cao nhất. Kết nối hiện đã hoạt động qua cấu hình mới. Xác minh dependency history và chạy rehearsal rồi mới apply:

```sh
npm run db:orders:plan
npm run db:orders:apply
npm run db:types:cloud
npm run typecheck
npm run build
npm run dev
```

`plan` chạy DDL và ghi history trong transaction rồi rollback; `apply` commit cả schema và history sau khi kiểm tra. Script tự chạy `20261204120000_authorized_order_details.sql` trước OMS nếu chưa được áp dụng, theo thứ tự trong cùng transaction. Chỉ hai migration đã duyệt này được phép tự áp dụng; thiếu migration nền tảng khác, version lạ, history bị hổng hoặc trùng version đều bị chặn với thông báo chỉ rõ nguyên nhân. Migration đã có trong history được bỏ qua. Script xác minh role `admin` có đủ 10 quyền OMS cả khi chạy lại. Script chỉ chấp nhận staging đã cấu hình đúng; không áp dụng production. Không có remote reset hoặc migration xóa dữ liệu. Nên triển khai schema trước mã ứng dụng vì RPC mới bắt buộc; thiếu schema sẽ fail closed và hiển thị lỗi tiếng Việt.

## Trạng thái áp dụng và giới hạn còn lại

**Đã áp dụng lên Supabase staging** cả `20261204120000_authorized_order_details.sql` và `20261205064231_admin_order_management.sql` sau khi rehearsal thành công. Migration history, 10 quyền OMS của role `admin`, và truy vấn list/detail bằng quyền của một admin hiện có đều đã được xác minh. Kiểm tra PostgREST anonymous bị từ chối đã đạt. Không reset database, không tạo tài khoản/đơn giả trên staging và không thay user role assignments. **Chưa áp dụng production**; vẫn cần smoke test Google OAuth/Next SSR bằng phiên đăng nhập thật trước khi tuyên bố sẵn sàng production. Người đang đăng nhập chỉ cần tải lại `/admin/orders` vì quyền được đọc trực tiếp từ database.

Tìm chuỗi literal đang sử dụng scan server có giới hạn độ dài; không thêm trgm khi chưa có số liệu production. Các chỉ mục phục vụ order/date/payment và kế hoạch được lưu, nhưng chưa benchmark dữ liệu thật. Giao diện chi tiết tải snapshot items của một đơn; note/activity chỉ tải 50 lần đầu và có tải thêm.

Không thực hiện hoàn tiền, hủy đơn đã trả tiền, đối soát tồn kho legacy/biến thể bị xóa, xử lý thanh toán `store`, nhiều tài khoản nhận tiền, carrier/gateway integration, tracking tự động, refund/return, export/bulk, packing slip, sửa order items, email trạng thái hay resend. Không có Redis, queue hoặc backend mới.

## Tệp tạo và sửa

- Tạo routes: `src/app/admin/orders/{page,loading,error}.tsx`, `orders.css`, `[id]/{page,not-found}.tsx`, `src/app/api/admin/orders/route.ts`.
- Tạo component: `src/components/admin/orders/{order-list,order-detail,order-actions,order-history,refresh,shared}.tsx`.
- Tạo model/service: `src/lib/admin/orders/{model,queries}.ts`.
- Tạo migration `supabase/migrations/20261205064231_admin_order_management.sql`; cập nhật types `src/lib/supabase/database.types.ts` và permission identifiers `src/lib/auth/permissions.ts`.
- Sửa navigation/layout: `src/components/admin/admin-shell.tsx`, `src/app/admin/{layout,page}.tsx`.
- Sửa consumer khách: `src/lib/orders.ts`, `src/lib/checkout-client.ts`, `src/components/shopping/order-pages.tsx`, `src/app/shopping-enhancements.css`, `src/app/(storefront)/account/orders/orders.css`.
- Tạo scripts: `scripts/{apply-order-migration,setup-order-test-db,stop-order-test-db,test-admin-orders,validate-admin-orders}.mjs`; thêm planner whitelist `scripts/database/order-migrations.mjs` và regression tests `tests/order-migrations.test.mjs` cho migration phụ thuộc.
- Tạo test: `tests/admin-orders.test.mjs`, `tests/admin-orders/{browser-entry.tsx,next-navigation.ts,next-link.tsx,next-image.tsx,load-server.mjs}`; cập nhật `tests/auth.test.mjs`, cleanup DB fixture `scripts/test-database.mjs` và whitelist/matrix `scripts/test-rbac-sql.mjs`.
- Cập nhật `package.json`, `package-lock.json`; thêm tài liệu này và các artifacts kiểm chứng nêu trên. Không sửa checkout, cart hoặc email transport/template.


Quy trình chuyển khoản VietQR, cấu hình nhận tiền, migration và xác nhận thanh toán kết hợp: [Chuyển khoản VietQR thủ công](vietqr-payments.md).
