# Quản lý đơn hàng P1 — VOLT Store

> Môi trường hiện tại (13/12/2026): local dùng Supabase Cloud dev riêng; staging vẫn là project deploy. Chọn profile, migration và CI/CD theo [database-environments.md](database-environments.md). Các harness loopback bên dưới chỉ dành cho regression cô lập.


## Phạm vi và trạng thái triển khai

Đã triển khai trong repository: chọn đơn trên trang hiện tại; xác nhận/đóng gói hàng loạt; phiếu lấy hàng; kiểm hàng có lưu số lượng và sai lệch; hoàn tất/mở lại đóng gói; vận đơn thủ công; theo dõi vận đơn cho khách; in A4; xuất XLSX; email trạng thái qua transactional outbox; lịch sử, thử lại và chủ động gửi lại email; RBAC, RLS, RPC và kiểm thử.

Migration mới: `supabase/migrations/20261205110605_admin_order_operations_p1.sql`. Đã áp dụng thành công trên PostgreSQL 17 cô lập và **Supabase staging ngày 05/12/2026**, sau rehearsal rồi rollback để kiểm tra. Đã xác minh migration history, 23 quyền order của role admin, đọc chi tiết một đơn hiện có và dữ liệu P1 bằng role authenticated với danh tính admin hiện có qua SQL; PostgREST đã nhận hàm mới và vẫn từ chối anonymous. Không reset database, không tạo đơn giả hay thay user role assignments trên staging. **Chưa áp dụng production**; chưa deploy mã ứng dụng lên host, chưa cấu hình scheduler thật và chưa gửi email cho khách hàng thật. Kiểm tra SQL không thay thế kiểm thử hosted Auth/SSR bằng phiên người dùng thật.

## P0 được tái sử dụng

- `admin_order_list`, filter, phân trang, thống kê, bảng sáu cột thông tin, layout và token màu hiện có.
- `admin_mutate_order`, state machine, khóa catalog trước khóa order, version, kiểm tra quyền từ database và điều kiện thanh toán chuyển khoản.
- Checkout đã trừ tồn; `cancel_order_core` tiếp tục là đường hoàn kho duy nhất. Không có hệ thống tồn kho thứ hai.
- Xác nhận tiền thực nhận, ghi chú nội bộ, lịch sử xử lý, quyền truy cập khách hàng và guest session/proof.
- `sendEmail`, Resend SDK và `orderConfirmationEmail` hiện tại. Template xác nhận đặt hàng, sender mặc định hiện tại và luồng gửi sau checkout được giữ nguyên; transport chỉ thêm tùy chọn số lần thử cho worker.

Private function P0 được đổi tên thành `admin_mutate_order_p0`, bị thu hồi quyền gọi trực tiếp; facade cũ vẫn giữ nguyên chữ ký. Thao tác `ship` đi qua ghi vận đơn trước khi gọi lại transaction P0. Trigger database cũng chặn chuyển sang shipping nếu chưa hoàn tất đóng gói hoặc thiếu vận đơn. Lệnh bắt đầu packing của P0 khởi tạo checklist trong cùng transaction, dùng `ON CONFLICT DO NOTHING`.

## Luồng xử lý và bảo toàn tồn kho

`new → confirmed → packing → shipping → delivered` được giữ nguyên. `packed_at` và `packed_by` biểu diễn hoàn tất đóng gói khi trạng thái vẫn là `packing`.

1. Chọn tối đa các đơn đang hiển thị trên trang. Filter, tìm kiếm, sort hoặc đổi trang xóa lựa chọn. Không lưu lựa chọn trong localStorage.
2. Xác nhận/bắt đầu packing yêu cầu quyền hàng loạt và quyền thao tác gốc. Dialog nêu số đủ/không đủ điều kiện và lý do; chỉ xử lý tập đủ điều kiện sau xác nhận rõ ràng. Tối đa 50 đơn/request, tối đa bốn RPC đồng thời, transaction riêng cho từng đơn. Kết quả gồm `successful`, `skipped`, `failed`; lỗi mạng không chắc kết quả yêu cầu làm mới để đối chiếu.
3. Checklist lấy tên, SKU, biến thể và số lượng từ order item snapshot. Hình snapshot được ưu tiên; catalog chỉ cung cấp ảnh tham khảo khi thiếu. Có nút ±, nhập số trực tiếp, đủ hàng và báo sai lệch; tất cả thay đổi được giữ tạm trong React state, không gửi request hoặc lưu vào database sau từng thao tác. Chỉ khi nhấn **Hoàn tất đóng gói**, giao diện gửi toàn bộ checklist trong một request. Số lượng luôn là số nguyên trong `[0, quantity]`. Cả version đơn và version checklist được kiểm tra để không ghi đè thay đổi của nhân viên khác. Tải lại hoặc rời trang trước khi nhấn hoàn tất sẽ mất các thay đổi chưa gửi.
4. Sai lệch cần loại và ghi chú; giải quyết cần ghi chú. Nút hoàn tất vẫn bấm được khi chưa kiểm đủ. RPC `admin_submit_order_packing` lưu tiến độ đã gửi và trả danh sách sản phẩm thiếu số lượng hoặc còn sai lệch; chỉ lúc đó mới hiển thị thông báo chưa thể hoàn tất. Hoàn tất chỉ khi mọi sản phẩm đã kiểm đủ và không còn sai lệch. Sau hoàn tất, checklist khóa. Mở lại chỉ trước shipping, cần quyền riêng và lý do. Log số lượng chỉ ghi khi đi qua ranh giới đủ hàng; báo/giải quyết sai lệch và hoàn tất/mở lại luôn có log.
5. Bàn giao yêu cầu `orders.ship` và `orders.shipments.manage`, packing hoàn tất, điều kiện P0 và thông tin vận đơn. Ghi vận đơn và đổi trạng thái atomic; thất bại thanh toán/unique tracking không để lại vận đơn. Giao nội bộ/nhận tại cửa hàng không cần bịa mã vận đơn. Nhân viên phụ trách suy ra từ người xác thực tạo vận đơn.
6. Chỉ sửa vận đơn khi đang shipping; có previous/current trong activity log và không tự gửi thêm email. Sau delivered, vận đơn chỉ đọc. Phí khách trả, địa chỉ, tiền và order item không bị sửa.

Picking, packing, in, xuất Excel và gửi email không reserve, trừ hoặc hoàn kho. Hủy vẫn đi qua transaction P0. Không có bulk hủy, xác nhận tiền hoặc hoàn tất giao hàng.

## Dữ liệu và bảo mật

| Thay đổi | Ràng buộc và quyền truy cập |
| --- | --- |
| `orders.packed_at`, `packed_by` | Không tự backfill lịch sử; packed_by có FK và index |
| `order_item_packing_checks` | Unique order_item_id; số lượng yêu cầu suy ra từ item, không có trường số lượng yêu cầu chỉnh được; version và khóa row |
| `order_shipments` | Một vận đơn/đơn; unique tracking theo carrier sau chuẩn hóa chữ hoa/thường; actor và thời gian tạo/sửa |
| `order_email_outbox` | Unique event_id; snapshot tối thiểu, recipient, payload đã render, status/attempt/lease/provider ID |
| `order_export_logs` | Chỉ actor, scope, số đơn, thời điểm; không ghi PII hoặc file xuất |
| `order_activity_logs` | Mở rộng loại sự kiện packing/shipment/email; giữ cơ chế ghi log P0 |

Tất cả bảng mới bật RLS và thu hồi toàn bộ quyền bảng từ PUBLIC/anon/authenticated/service_role. Không có broad authenticated write policy. RPC public dùng SECURITY INVOKER; private SECURITY DEFINER là cầu nối theo mô hình P0, có search_path rỗng, tên bảng đầy đủ và kiểm tra quyền/danh tính. Các helper lõi không có quyền gọi trực tiếp từ client. Worker chỉ được cấp facade và helper tương ứng cho service_role, cùng USAGE schema private; không cấp quyền bảng.

Shipment URL chỉ chấp nhận HTTPS trên domain/subdomain `ghn.vn`, `ghn.online`, `giaohangtietkiem.vn`, `viettelpost.vn`, `vnpost.vn`, `jtexpress.vn`, `ninjavan.co`, `best-inc.vn`, `spx.vn`. Không chấp nhận credentials, port tùy ý, dấu cách, URL scheme khác hoặc tên miền giả có hậu tố ngoài danh sách. Không fetch URL từ backend. Với hãng khác, lưu tên/mã và bỏ trống URL.

DTO khách chỉ thêm `shipment.carrier`, `trackingNumber`, `trackingUrl`, `estimatedDeliveryAt` vào đường `get_order` đã xác thực ownership/session/proof. Không cấp SELECT public cho shipments, không lộ ghi chú, staff identity, checklist, outbox hay activity. Khách có thể sao chép mã và mở link ngoài an toàn.

## Ma trận quyền mới

Tất cả thao tác Admin còn cần `admin.access` và `orders.read`. Không thay user role assignments. Quyền của vai trò khác được giữ nguyên; không tự cấp quyền P1 cho `inventory_manager`.

| Quyền | admin | order_manager | Điều kiện bổ sung |
| --- | --- | --- | --- |
| orders.bulk.confirm | Có | Có | orders.confirm |
| orders.bulk.pack | Có | Có | orders.pack |
| orders.picking.read | Có | Có | Chỉ confirmed/packing |
| orders.packing.manage | Có | Có | Chỉ packing chưa hoàn tất |
| orders.packing.reopen | Có | Không | Đã packed, chưa shipping, có lý do |
| orders.shipments.read | Có | Có | Dữ liệu nội bộ chỉ cho staff |
| orders.shipments.manage | Có | Có | Handover còn cần orders.ship |
| orders.print | Có | Có | Đọc tài liệu qua RPC riêng |
| orders.export | Có | Không | Giới hạn số đơn/dòng sản phẩm |
| orders.export.pii | Có | Không | Email và địa chỉ trong XLSX; còn cần orders.export |
| orders.email.read | Có | Không | Lịch sử không chứa raw provider response/payload |
| orders.email.retry | Có | Không | Cần email.read; chỉ failed, trong cửa sổ idempotency |
| orders.email.resend | Có | Không | Cần email.read; xác nhận, trạng thái hiện tại và giới hạn gửi lại |

Role admin có tổng cộng 23 quyền `orders.*`: 10 P0 và 13 P1. Export email/địa chỉ có quyền tách biệt; tên/điện thoại thuộc dữ liệu vận hành đã được `orders.read` cho phép.

## Phiếu và xuất dữ liệu

- `/admin/orders/[id]/print`: phiếu đơn hàng có tổng tiền; không gọi là hóa đơn VAT.
- `/admin/orders/[id]/packing-slip`: phiếu kho có sản phẩm/SKU/biến thể/số lượng, recipient và ghi chú khách, không có nội bộ hoặc giá.
- `/admin/orders/packing-slips?ids=…`: in nhiều phiếu qua một lần mở trang, tối đa 50 đơn.
- `/admin/orders/picking-list?ids=…`: tối đa 50 đơn confirmed/packing; gộp theo variant ID, hoặc SKU snapshot + biến thể lịch sử khi không còn ID. Nếu không còn cả hai định danh, giữ riêng từng item. Phân bổ theo đơn luôn được giữ. In cần quyền print.

CSS A4 ẩn sidebar/header/nút, dùng đen trắng, cho phép tên/địa chỉ dài xuống dòng, lặp table header và chia trang giữa phiếu. Native browser print, không có dịch vụ PDF.

`POST /api/admin/orders/export` có scope `selected` (tối đa 100 đơn trên trang) hoặc `filtered` (mọi đơn khớp filter/tìm kiếm, không phụ thuộc pagination). XLSX tạo server bằng `write-excel-file@4.1.1` với hai sheet “Đơn hàng”, “Chi tiết sản phẩm”. Header đậm, freeze dòng đầu, cột có độ rộng, số tiền/số lượng là numeric; điện thoại/SKU/tracking là String cell, không bao giờ tạo formula node cho `=`, `+`, `-`, `@`. Date/time dùng Asia/Ho_Chi_Minh. Filter được kiểm tra bằng RPC list P0 rồi lấy tập ID có giới hạn trong một statement; không tải toàn bộ DB vào browser hay query từng order qua mạng. File trả về no-store, không ghi public storage. Mặc định giới hạn 5.000 đơn / 20.000 item, hard ceiling 5.000 / 50.000. Vượt giới hạn phải thu hẹp lựa chọn/filter.

## Email outbox, thử lại và retention

Activity event confirmed/shipping/delivered/cancelled tạo job trong cùng transaction. Không tạo email cho packing, chỉnh tracking hoặc migration lịch sử. Không có địa chỉ email thì không tạo job. Cancellation email dùng lý do phù hợp cho khách, không copy lý do nội bộ. Delivered email chỉ nói đã xác nhận thanh toán khi payment record của đơn thực sự ghi paid. Template Việt có HTML table/inline CSS và plain text, escape snapshot; không sửa template checkout hiện tại.

`POST /api/internal/order-emails` chỉ nhận bearer secret scheduler (tối thiểu 32 ký tự), so sánh constant time; không nhận recipient hoặc payload từ request. Mỗi lần claim tối đa ba job (RPC hard limit 10), `FOR UPDATE SKIP LOCKED`, token riêng cho từng lease. Lease mười phút; worker bỏ dở được claim lại với token mới, worker cũ không thể hoàn tất job đó. Mỗi send timeout năm giây, worker không tự retry inline; vòng kế tiếp do outbox điều phối. Giữa send có 600 ms để giới hạn tốc độ của một worker. Chỉ cấu hình một scheduler thường trực; 429 do lưu lượng khác được retry.

Retry delay 60, 120, 240, 480… giây, tối đa 3.600 giây; mặc định năm attempts mỗi vòng, cấu hình từ 1 đến 10. 429/5xx/network timeout được retry; lỗi permanent dừng ngay. Chỉ lưu mã lỗi allowlist, không lưu raw provider message. Retry thủ công giữ job ID và attempt count, mở vòng thử mới và ghi activity; tối đa năm yêu cầu/order/ngày. Provider acceptance là “Đã gửi”, không có khẳng định delivered/read inbox.

Resend idempotency key `order-status/<job UUID>` giữ ổn định cho mọi retry của cùng job. Lần thử đầu lưu HTML/text/subject/sender/reply-to đã render để deployment hoặc thay env không làm thay nội dung retry. Recipient dùng snapshot đã được lưu, không cho nhập email tùy ý. Resend lưu idempotency key trong 24 giờ; hệ thống dừng retry sau 23 giờ kể từ attempt đầu để tránh gửi lại do timeout mơ hồ sau cửa sổ deduplication. Job hết hạn cần đối chiếu ở nhà cung cấp trước khi operator xử lý tiếp; không tuyên bố exactly-once.

Gửi lại có chủ đích chỉ dùng job đã sent ứng với trạng thái hiện tại, bắt buộc xác nhận và quyền resend; tạo job/event mới với recipient từ order và thông tin vận đơn hiện tại. Chặn khi còn job pending/processing, tối đa ba lần/order/ngày và cách nhau 15 phút. Sửa tracking không tự tạo email; có thể chủ động gửi lại thông báo shipping qua lịch sử.

Mỗi worker run dọn tối đa 500 job sent/failed cũ hơn 90 ngày; activity event được giữ. Recipient và payload bị xóa cùng job terminal quá hạn. Pending/processing không bị xóa tự động. Lịch sử Admin tải 20 dòng/lần; notes/activity vẫn dùng phân trang P0.

## Scheduler và biến môi trường

Không có scheduler đáng tin cậy sẵn trong repository. Chưa tạo lịch ngoài môi trường vì chưa xác định host/plan có hỗ trợ tần suất một phút. Không dùng browser request hoặc Next `after()` thay cho scheduler.

Biến server cần thêm/cấu hình:

| Biến | Mục đích |
| --- | --- |
| MACHMO_ORDER_EMAIL_CRON_SECRET | Secret ngẫu nhiên tối thiểu 32 ký tự, chỉ app server và scheduler biết |
| MACHMO_EMAIL_MAX_ATTEMPTS | Mặc định 5, từ 1–10 |
| MACHMO_EXPORT_MAX_ORDERS | Mặc định/hard limit 5000 |
| MACHMO_EXPORT_MAX_ITEMS | Mặc định 20000, hard limit 50000 |
| RESEND_API_KEY, RESEND_FROM_EMAIL | Cấu hình Resend hiện có; worker yêu cầu sender rõ ràng |
| RESEND_REPLY_TO | Tùy chọn; được snapshot ở attempt đầu |
| MACHMO_SITE_ORIGIN | Origin ứng dụng thật, dùng cho link tra cứu và scheduler CLI |
| SUPABASE_SERVICE_ROLE_KEY | Chỉ server worker, giữ kiểm tra environment/project hiện có |

Các biến Auth/Supabase/site origin/guest signing đang dùng tiếp tục giữ nguyên. `SUPABASE_DATABASE_URL` chỉ dành cho operator migration, không đưa DB owner credential vào web runtime. Không có secret NEXT_PUBLIC mới.

Ví dụ tạo secret trên workstation, lưu vào secret manager của app và scheduler:

```sh
openssl rand -hex 32
```

Chạy một lượt từ development server sau khi đã cấu hình `.env.local` (chỉ xử lý job persisted, không gửi cho địa chỉ tùy ý):

```sh
npm run dev
# Trong terminal khác:
npm run jobs:order-emails
```

Ví dụ system cron trên host có Node 22+ và một bản repository, sau khi điền **đường dẫn thật**. File `/etc/machmo/order-email-worker.env` chỉ cần `MACHMO_SITE_ORIGIN` và `MACHMO_ORDER_EMAIL_CRON_SECRET`, quyền đọc giới hạn cho scheduler. App server giữ Supabase/Resend secrets riêng.

```cron
* * * * * cd /srv/machmo && /usr/bin/node --env-file=/etc/machmo/order-email-worker.env scripts/run-order-email-worker.mjs >> /var/log/machmo-order-emails.log 2>&1
```

Scheduler khác phải gọi HTTPS POST tới `<MACHMO_SITE_ORIGIN>/api/internal/order-emails` mỗi phút, header `Authorization: Bearer <secret>`, không body, timeout ít nhất 30 giây; host ứng dụng phải cho phép thời gian chạy tới 60 giây. Không ghi bearer token vào log. Với backlog lớn hơn ba job/phút cần đo throughput/rate limit và điều chỉnh cấu hình triển khai sau; chưa có benchmark production.

## Kiểm chứng đã thực hiện

| Kiểm tra | Kết quả |
| --- | --- |
| P0 trước thay đổi | 36/36 database checks; unit 74/75, một lỗi sender đã có |
| `npm run typecheck` | Đạt |
| `npm run lint` | Đạt; ba warning đã có ở storefront/product UI |
| `npm run build` | Đạt với Next.js 16.4.6 |
| `npm test` | 83/84; tám P1 unit checks mới đều đạt; lỗi sender cũ vẫn tồn tại |
| `npm run test:orders:db` | 62/62: 36 P0 + 26 P1, gồm batch packing, rollback toàn bộ khi stale, tranh chấp completion/checklist/claim job thật |
| `npm run test:db` | 18/18 checkout/catalog/inventory/ownership/concurrency checks; pgTAP không chạy trên harness tối thiểu |
| `npm run test:orders:admin:browser` | 13 nhóm UI/HTTP đạt, real local RPC, viewport 1440/900/375 và axe A/AA |
| `npm run test:orders:p1:upgrade` | Bốn checks đạt trên DB local tạm dựng từ toàn bộ P0 migrations |
| Supabase advisors local | Không có ERROR; bảy WARN auth_rls_initplan từ policy cũ, không có cảnh báo P1 mới |
| `npm run db:orders:plan` | Rehearsal staging đạt, rollback, xác minh 23 quyền admin |
| `npm run db:orders:apply` | Đã commit P1 lên staging ngày 05/12/2026; đọc detail/P1 bằng quyền admin qua SQL thành công, anonymous PostgREST bị chặn |

Lỗi unit có sẵn: `tests/email.test.mjs:266` mong fallback `VOLT Store <onboarding@resend.dev>`; transport ở HEAD sử dụng `VOLT Store <noreply@devqsaur.click>`. P1 giữ fallback hiện tại để không đổi hành vi P0; production/worker vẫn phải cấu hình sender thật. Không che lỗi bằng bỏ qua test.

Harness browser thay transport session và Next navigation/image/link, giữ nguyên production components/POST handler và gọi PostgreSQL RPC thật. Đó không phải kiểm thử Google OAuth/SSR với phiên Supabase thật. Email provider được mock trong automated tests; không gửi email cho khách thật. File XLSX được mở ZIP/XML để kiểm tra cell types, formula nodes, timezone, hai sheet và freeze header.

Artifacts: `artifacts/database/admin-orders.json`, `order-p1-upgrade.json`, `order-p1-unit-tests.json`, `order-p1-advisors.json`, `order-migration-plan.json`, `order-migration-apply.json`, `order-p1-staging-read-verification.json`, `artifacts/admin-orders/results.json`, screenshots cùng thư mục. Generated types được tạo bằng Supabase CLI từ DB local có toàn bộ migrations. Cluster test đã được dừng sau kiểm chứng.

## Lệnh kiểm chứng và triển khai

Không reset remote hoặc database đang có dữ liệu. Với PostgreSQL 17 Homebrew trên workstation, setup dưới đây tạo cluster loopback riêng; phải stop cluster test cũ trước nếu đã chạy. `MACHMO_PG_BIN` có thể chỉ định binary PostgreSQL khác.

```sh
npm ci
npm run db:orders:setup-test
export MACHMO_TEST_DATABASE_URL='postgresql://postgres@127.0.0.1:56332/postgres'
npm run test:orders:p1:upgrade
npm run test:orders:db
MACHMO_TEST_SKIP_PGTAP=1 npm run test:db
npm run test:orders:admin:browser
node --test tests/admin-order-operations.test.mjs
npm test
npm run typecheck
npm run lint
npm run build
supabase db advisors --db-url 'postgresql://postgres@127.0.0.1:56332/postgres?sslmode=disable' --type all --level warn --fail-on error
npm run db:orders:stop-test
```

Sinh types local bằng CLI (chỉ copy nếu generation thành công):

```sh
supabase gen types --db-url 'postgresql://postgres@127.0.0.1:56332/postgres?sslmode=disable' --lang typescript --schema public > /tmp/order-p1-types.ts
# Kiểm tra output rồi mới thay src/lib/supabase/database.types.ts.
```

Staging deploy cần schema trước mã ứng dụng. Operator command hiện cho phép đúng bốn order migrations có version, còn lịch sử lạ/hổng/dependency ngoài danh sách sẽ fail closed. Migration P1 đã được apply lên staging đang cấu hình; các lệnh dưới đây dành cho lần triển khai hoặc kiểm tra tiếp theo, script tự bỏ qua migration đã có trong history:

```sh
npm run db:orders:plan
npm run db:orders:apply
npm run db:types:cloud
npm run typecheck
npm run build
# Deploy bằng quy trình hiện có, rồi cấu hình scheduler mỗi phút.
```

Helper `apply` chỉ chấp nhận staging đã khớp project và TLS CA. Production cần migration pipeline hiện có, review migration mới và backup theo quy trình vận hành; không dùng reset hay chạy staging helper để lách guard. Sau deploy: smoke test bằng phiên staff thật, một order test được ủy quyền, packing/handover/customer lookup/export; xác minh cron secret, domain Resend, provider acceptance và retry trên địa chỉ thử được ủy quyền.

## Tệp tạo và thay đổi

- Migration mới trong `supabase/migrations`; generated `src/lib/supabase/database.types.ts`.
- Model/query/capabilities P0: `src/lib/admin/orders/{model,queries}.ts`, `src/lib/auth/permissions.ts`; thêm `{operations,bulk,export}.ts`, `documents.tsx`.
- Admin list/detail/action/table; thêm `bulk-actions`, `operation-dialog`, `packing-checklist`, `shipment`, `email-history`, `order-documents`, `print-button` trong `src/components/admin/orders`.
- Các page print/packing-slip/picking-list/packing-slips và `src/app/admin/orders/orders.css`; không đổi global color tokens.
- `src/app/api/admin/orders/route.ts`; thêm `export/route.ts`, `src/app/api/internal/order-emails/route.ts`.
- `src/lib/email/templates/order-status.ts`, `src/lib/server/order-email-worker.ts`; transport `send-email.ts` thêm tùy chọn attempts, giữ mặc định P0.
- Tracking: `src/lib/checkout-client.ts`, `src/components/shopping/order-pages.tsx`.
- Tests: `tests/admin-order-operations.test.mjs`, mở rộng `scripts/test-admin-orders.mjs` và module `scripts/database/test-order-operations.mjs`, browser harness, `scripts/test-order-p1-upgrade.mjs`; cập nhật cleanup/table allowlist/permission matrix của test P0.
- Migration operator/planner và regression tests; scheduler CLI `scripts/run-order-email-worker.mjs`; `package.json`, lockfile, `.env.example`, tài liệu này và liên kết từ `docs/admin-orders.md`.

Giới hạn còn lại: schema P1 đã apply staging nhưng chưa deploy mã ứng dụng lên host hoặc apply production; chưa cấu hình schedule/provider domain thật; chưa kiểm thử hosted Auth/SSR; lỗi sender baseline; chưa benchmark dữ liệu production hoặc tải email lớn. Carrier API, partial fulfillment, nhiều kiện, quét barcode, VAT/refund/return và các mục P2 đều ngoài phạm vi.

## Khắc phục lỗi trang chi tiết ngày 05/12/2026

Nguyên nhân: ứng dụng gọi `admin_order_p1` trong trang `/admin/orders/[id]`, còn staging mới có P0. PostgREST trả `PGRST202` do thiếu hàm. Đã chạy plan rồi apply migration P1 bằng operator helper có kiểm tra staging/project/TLS, sau đó xác minh đọc `admin_order_detail` và `admin_order_p1` cho một đơn hiện có bằng quyền admin qua SQL. Không thay trạng thái, thanh toán hoặc tồn kho của đơn để kiểm thử. Nút “Thử lại” trong `src/app/admin/orders/error.tsx` cũng đổi sang `retry()` theo API Next.js hiện tại để tải lại server data. Typecheck, ESLint của tệp và 15 kiểm thử P1/migration planner đều đạt. Người dùng cần tải lại trang; chưa kiểm thử bằng phiên đăng nhập thực trong trình duyệt của người dùng.

## Kiểm hàng chỉ gửi khi hoàn tất — 05/12/2026

Migration bổ sung `20261205120427_packing_submit_on_completion.sql` tạo `admin_submit_order_packing` (public invoker/private definer), dùng quyền `orders.packing.manage` hiện có. Đã kiểm thử local, rehearsal và áp dụng staging; không thay đổi bảng hoặc quyền người dùng. Mỗi lần hoàn tất nhận đủ tối đa 50 item của đơn, khóa catalog → order → checklist theo thứ tự, kiểm tra tất cả version trước ghi và tái sử dụng validator/audit P1 trong cùng transaction.

Nếu còn thiếu hàng hoặc sai lệch, RPC trả `completed:false`, version/checklist mới và `issues` từ snapshot order item; tiến độ đã gửi được lưu để tiếp tục và order vẫn packing. Nếu đủ, đánh dấu packed atomically và mở handover. Dữ liệu sai định dạng, số lượng ngoài giới hạn hoặc conflict sẽ rollback toàn bộ. Không reserve/trừ/hoàn kho. Các RPC thao tác đơn lẻ cũ vẫn giữ để bảo toàn tương thích, nhưng giao diện kiểm hàng không gọi chúng sau mỗi chỉnh sửa nữa. Mở lại đóng gói vẫn là thao tác riêng có quyền và lý do.

Browser regression đã kiểm tra không có POST khi nhập/tăng/giảm/đủ hàng/báo hoặc giải quyết sai lệch; mỗi lần nhấn hoàn tất chỉ có một POST. Lần gửi thiếu số lượng báo rõ mặt hàng và số lượng thiếu; lần gửi còn sai lệch báo chưa giải quyết; lần gửi đủ mới bật handover. Tiến độ chưa gửi không tồn tại sau reload, tiến độ của lần submit thiếu hàng vẫn đọc lại được. Database suite đạt 62 checks; browser suite 13 nhóm; unit/migration planner liên quan 16/16; typecheck, lint và build đạt. Full unit 83/84 với lỗi sender baseline nêu trên. Advisors local không có ERROR, chỉ bảy warning RLS initplan cũ.

Migration được áp dụng lên Supabase staging bằng `npm run db:orders:plan` rồi `npm run db:orders:apply`. Artifacts `order-migration-{plan,apply}.json` ghi version mới; `packing-submit-staging-verification.json` xác minh RPC có trong schema cache, kiểm tra quyền admin và anonymous vẫn bị chặn. Không thay đổi dữ liệu đơn thật để thử nghiệm. Chưa deploy ứng dụng lên host hoặc apply production.
