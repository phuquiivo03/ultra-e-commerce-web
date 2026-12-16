# Chuyển khoản VietQR thủ công

> Môi trường hiện tại (13/12/2026): local dùng Supabase Cloud dev riêng; staging vẫn là project deploy. Chọn profile, migration và CI/CD theo [database-environments.md](database-environments.md). Các harness loopback bên dưới chỉ dành cho regression cô lập.


## Phạm vi và kết quả kiểm tra

Checkout chỉ nhận `bank_transfer` cho đơn mới. Khách và nhân viên vẫn có thể tra cứu, xử lý các đơn COD đã tạo. VietQR chỉ tạo mã chuyển khoản; nhân viên kiểm tra khoản ghi có tại ngân hàng trước khi xác nhận. Giá theo số lượng, kiểm tra tồn kho, quyền sở hữu đơn, RBAC/RLS và quy trình P0/P1 được giữ nguyên. Không dùng thêm dịch vụ trả phí, Redis, backend riêng, API Zalo hoặc tải ảnh chứng từ lên Supabase.

Audit kho mã và Cloud staging ngày 06/12/2026 cho thấy:

- Không có cổng VNPay, khởi tạo giao dịch, return/IPN handler hay bí mật VNPay trong mã nguồn hiện tại. `online` là chức năng mô phỏng cũ; mã nguồn đó được giữ lại nhưng không xuất hiện trong bộ chọn thanh toán.
- Trước khi bỏ COD, checkout nhận `cod` và `bank_transfer`. Tại thời điểm audit, Cloud staging có 10 đơn COD, không có giao dịch VNPay hoặc chuyển khoản đang chờ. Đây là kết quả audit staging, không phải cam kết về môi trường production khác.
- Kho đã có bảng `order_payment_confirmations`, hoạt động đơn hàng, email outbox và kiểm soát hủy/hoàn tồn kho. Không có Notification Center dùng được; báo cáo chuyển khoản xuất hiện trong lịch sử và bộ lọc Admin.
- Kho không có bộ tạo VietQR nội bộ. Quick Link được chọn vì không cần khóa API hoặc hạ tầng mới; `sharp` đã có sẵn để chuyển ảnh sang PNG.
- Coupon và hóa đơn điện tử chưa được bật trong checkout thực tế; RPC vẫn từ chối các tính năng này. Không thêm dữ liệu giả hoặc cơ chế giảm giá song song.

## Cấu hình để bật

Đặt biến **server-only** trong môi trường triển khai; không dùng tiền tố `NEXT_PUBLIC_`:

| Biến | Giá trị / yêu cầu |
| --- | --- |
| `PAYMENT_BANK_BIN` | `970418` |
| `PAYMENT_BANK_NAME` | `BIDV` |
| `PAYMENT_BANK_ACCOUNT_NUMBER` | `7110428482` |
| `PAYMENT_BANK_ACCOUNT_NAME` | Tên đăng ký thực tế tại ngân hàng, viết hoa không dấu, 5–50 ký tự chữ/số/khoảng trắng |
| `ZALO_SUPPORT_URL` | Địa chỉ chính thức dạng `https://zalo.me/<identifier>`, 3–100 ký tự chữ/số/`_`/`-`, không query/fragment |
| `PAYMENT_REVIEW_AFTER_HOURS` | Tùy chọn, số nguyên 1–8760: ngưỡng đưa đơn vào danh sách cần rà soát, **không** tự hủy |

`.env.example` để trống tên chủ tài khoản và Zalo để tránh điền thông tin phỏng đoán. Khi triển khai thay đổi này, chuyển URL đang dùng từ `PAYMENT_ZALO_URL` sang `ZALO_SUPPORT_URL` trong cấu hình môi trường. Shop vẫn cần đối chiếu tên đăng ký và liên hệ chính thức. Các tệp `.env` và `.env.local` thật không được agent sửa. Thiếu/sai một trường nhận tiền hoặc Zalo sẽ tạm dừng đặt hàng; RPC cũng từ chối tạo mới với `PAYMENT_CONFIGURATION_REQUIRED`. DTO checkout chỉ trả danh sách phương thức và thông báo vận hành.

Cấu hình phải được xác minh với chủ shop và triển khai sau migration. Thay đổi tài khoản/Zalo chỉ áp dụng cho đơn mới; đơn đang chờ dùng bản chụp đã lưu. Không cập nhật hàng loạt bản chụp của đơn cũ.

## Luồng khách hàng

1. Checkout hiển thị “Chuyển khoản ngân hàng (VietQR)”, hướng dẫn chuyển khoản và nút “Đặt hàng & nhận mã QR”. Khách được hướng dẫn liên hệ cửa hàng nếu VietQR chưa khả dụng hoặc tổng đơn là 0 ₫.
2. RPC checkout hiện tại kiểm tra biến thể, giá bậc, tổng tiền và phí giao hàng; tạo đơn và trừ tồn kho một lần trong giao dịch. Không tin tổng tiền/tài khoản gửi từ trình duyệt. Phát lại cùng yêu cầu dùng lại đơn cũ, kể cả khi cấu hình ngân hàng thay đổi hoặc tạm thiếu.
3. `/checkout/payment/[orderId]` tra cứu đơn đã lưu bằng tài khoản chủ đơn, cookie khách ký số hoặc mã bảo mật. Mã đơn/nội dung chuyển khoản không phải thông tin xác thực. Người dùng ở thiết bị khác có thể nhập mã bảo mật trong trang tra cứu; proof được giữ trong context khi chuyển sang trang thanh toán, không đưa vào URL.
4. Trang thanh toán hiển thị trạng thái, tổng tiền chính xác, ảnh VietQR, thông tin nhận tiền, từng nút sao chép, lưu PNG, hướng dẫn bốn bước và liên hệ Zalo. Người dùng tự gửi ảnh; nội dung sao chép chứa mã đơn, số tiền, nội dung chuyển khoản, không chứa thông tin cá nhân hoặc proof.
5. “Tôi đã chuyển khoản” chỉ lưu `payment_reported_at` và một sự kiện duy nhất. Trạng thái vẫn `new + pending`; không trừ tồn kho, không gửi email thành công và không tự xác nhận đơn.
6. “Kiểm tra trạng thái” gọi tra cứu an toàn hiện có. Không polling hoặc Realtime mới. Khách có thể đóng trang và quay lại; quyền truy cập khách vẫn theo cookie/proof hiện có (cookie 30 ngày).
7. Đơn đã thanh toán loại bỏ chỉ dẫn chuyển tiền; đơn đã hủy chỉ hướng dẫn liên hệ shop để đối soát, không mở lại đơn hoặc tạo giao dịch mới.

## Mã tham chiếu và dịch vụ ảnh

Mã tra cứu gốc là `MM-` + 32 ký tự hex (35 ký tự, có dấu gạch). Giữ nguyên mã này. Đơn chuyển khoản mới nhận `payment_reference` riêng: `MM` + 20 ký tự hex ngẫu nhiên, **22 ký tự chữ/số**, UNIQUE trong database; không cắt ngắn mã đơn. Không backfill tham chiếu hoặc tài khoản chưa biết của đơn lịch sử. Admin tìm được đơn bằng tham chiếu.

Đã đối chiếu tài liệu hiện hành [Quick Link](https://www.vietqr.io/qr-dong) và [thông báo tháng 10/2026](https://www.vietqr.io/thong-bao-cap-nhat). Quick Link hiện khuyến khích SVG; PNG/JPEG có kế hoạch ngừng hỗ trợ trong năm 2027, còn `/v2/generate` ngừng từ 01/01/2027. Không sử dụng endpoint Generate đó.

`vietQrUrl` dùng URLSearchParams cho `amount`, `addInfo`, `accountName` và mẫu `compact2.svg` tại **duy nhất** `img.vietqr.io`. Tham chiếu 22 ký tự cũng phù hợp giới hạn 25 ký tự bảo thủ của nhiều ứng dụng ngân hàng. Không có thao tác cắt/chuyển nội dung tham chiếu. `accountName` là phần chữ hiển thị, không phải chứng minh quyền sở hữu tài khoản trong chuẩn QR.

Dịch vụ bên ngoài nhận BIN, số tài khoản nhận, tên chủ tài khoản nhận, số tiền và tham chiếu thanh toán. **Không** gửi tên/số điện thoại/địa chỉ/email khách hoặc thông tin sản phẩm. Lớp `paymentQrImage` có thể được thay bằng bộ tạo nội bộ trong tương lai mà không thay đổi mô hình thanh toán.

`POST /api/orders/payment/qr` xác thực đơn bằng cơ chế hiện có rồi xây URL từ bản chụp đã lưu; bỏ qua URL/tài khoản/tổng tiền gửi từ khách. Không redirect; timeout 8 giây; giới hạn đọc 1 MiB và ảnh tối đa 4 triệu pixel; kiểm tra định dạng/kích thước và chặn tham chiếu SVG bên ngoài, script, entity. Server chuyển sang PNG 540px; trình duyệt hiển thị khoảng 270–280px và tải bằng blob cùng nguồn nên không phụ thuộc CORS. Phản hồi chứa `private, no-store`, không công khai cache dữ liệu thanh toán.

Khi dịch vụ ảnh lỗi, không tạo thêm đơn. Thông tin tài khoản và các nút sao chép vẫn hoạt động; có nút thử tải lại mã.

## Migration, RPC và bảo mật

Migration bổ sung: `supabase/migrations/20261206070852_manual_vietqr_bank_transfer.sql`.

- Thêm `orders.payment_reference` (UNIQUE), `payment_bank_snapshot`, `payment_reported_at` và chỉ mục báo chuyển khoản đang chờ.
- Bổ sung `order_payment_confirmations.transaction_at`; mở rộng scope tham chiếu từ scope cửa hàng cũ sang `BIN:ACCOUNT` cho đơn mới. Giữ UNIQUE `(receiving_account_scope, transaction_reference)`; đối chiếu scope cũ để ngăn dùng lại mã giữa hai thế hệ.
- Giữ nguyên chứng từ cũ, không đổi phương thức lịch sử, không tạo timestamp/phương thức/tài khoản giả cho lịch sử.
- `public.create_order(..., p_payment_config jsonb default null)` bọc core giá/tồn kho/idempotency hiện có; chỉ service role gọi được. Core cũ chuyển vào schema private và thu hồi quyền gọi trực tiếp. Tham số cấu hình được route lấy từ môi trường máy chủ, không lấy từ request.
- `public.report_bank_transfer(code, actor, session_hash, proof_hash)` chỉ service role; kiểm tra quyền sở hữu/proof, khóa đơn, ghi một lần và trả DTO an toàn.
- `admin_mutate_order` thêm action `confirm_bank_transfer`; không cần API/RPC tài chính song song. Cả route, facade và private core đều giữ quyền và trạng thái nhất quán. Action `payment` trên đơn mới có snapshot cũng đi qua thao tác kết hợp.
- Mở rộng DTO khách qua `get_order` sau bước xác thực; chỉ thêm tham chiếu, bản chụp nhận tiền, thời điểm báo/xác minh. Ghi chú xác minh và danh tính nhân viên không được đưa vào DTO khách.
- Mở rộng RPC danh sách/chi tiết/export hiện có với tham chiếu, báo chuyển khoản và rà soát theo cấu hình; tìm kiếm không đưa dữ liệu riêng tư vào URL.

Không thêm quyền RBAC mới hoặc policy RLS nới lỏng. Thao tác kết hợp yêu cầu **cả** `orders.payment.manage` và `orders.confirm`, cùng `admin.access`/`orders.read`. Staff chỉ xử lý đơn không được tự xác nhận tiền. Bảng chứng từ/ghi chú/outbox tiếp tục không có quyền truy cập REST trực tiếp của khách hay staff.

## Quy trình Admin

Bảng đơn giữ các cột hiện tại, nhãn ngắn “COD” / “VietQR”, trạng thái và chỉ dấu khách đã báo. Bộ lọc có phương thức, thanh toán, khách báo đang chờ và tùy chọn rà soát theo giờ.

“Xác nhận thanh toán & đơn hàng” mở dialog gồm mã đơn/tham chiếu, khách, số tiền dự kiến, tài khoản nhận đã lưu, thời điểm báo, số tiền thực nhận, mã giao dịch, thời điểm thực tế tùy chọn và ghi chú nội bộ. Staff phải kiểm tra ghi có trong BIDV và đánh dấu xác nhận rõ ràng. **Ảnh Zalo chỉ hỗ trợ đối chiếu, không chứng minh tiền đã về.**

Một giao dịch database khóa theo thứ tự hiện có (catalog rồi đơn), đọc lại trạng thái, kiểm tra quyền/số tiền/mã giao dịch/tồn kho/hủy, rồi ghi chứng từ, chuyển `payment_status=paid`, `status=confirmed`, ghi thời điểm/người xử lý, hoạt động và **một** email outbox. Không trừ hoặc giữ hàng lần nữa. Phát lại cùng xác nhận hợp lệ trả kết quả cũ, không thêm chứng từ/email. Xác nhận đồng thời, hủy đồng thời và trùng mã giữa đơn đã được kiểm tra bằng các kết nối Postgres độc lập.

Số tiền phải bằng **đúng** tổng đơn. Thiếu/thừa tiền không xác nhận; dùng ghi chú nội bộ và đối soát thủ công. Không tự đổi tổng đơn, phân bổ nhiều giao dịch, chia thanh toán hoặc tự hoàn tiền. Nhập đầy đủ mã giao dịch do ngân hàng cấp, không dùng số thứ tự trong ngày; mã thiếu tính duy nhất cần staff đối soát thay vì sửa scope để vượt kiểm tra.

Đơn lịch sử `new + paid` dùng xác nhận đơn cũ, không thêm chứng từ lần nữa. `confirmed + paid` vẫn đọc được và không ghi đè thông tin xác minh. Đơn lịch sử chưa có snapshot không có QR hoặc tài khoản suy đoán; nhân viên đối chiếu tài khoản thực tế trước khi xử lý. Trạng thái legacy thiếu đối soát tồn kho giữ nguyên chặn cũ.

Bulk confirmation tiếp tục chỉ nhận COD hợp lệ hoặc đơn đã xác minh tiền. Không có bulk payment verification. Sau báo chuyển khoản, Admin hủy đơn phải kiểm tra ngân hàng và xác nhận checkbox bổ sung; hủy/khôi phục tồn kho dùng core giao dịch cũ. Đơn paid tiếp tục không được hủy theo quy trình chưa có hoàn tiền.

## Email và công việc vận hành

Email tạo đơn dùng mẫu tiếp nhận hiện có với lời giải thích đang chờ thanh toán/xác minh. Email sau xác minh dùng sự kiện `confirmed` của P1, ghi rõ phương thức, số tiền đã xác minh, đã thanh toán/đã xác nhận, tóm tắt và link tra cứu. Sự kiện `payment_confirmed` không tạo thêm email. Resend chạy ngoài giao dịch, tiếp tục lease/retry/idempotency outbox; thất bại gửi không hoàn tác xác nhận tiền.

Trong quá trình kiểm thử đã sửa fallback sender development khớp hướng dẫn/test hiện có (`VOLT Store <onboarding@resend.dev>`); hosted production vẫn bắt buộc `RESEND_FROM_EMAIL` đã xác minh. Không gửi email thật trong các bài kiểm tra.

Không có chính sách hết hạn đơn tự động trong kho mã. Chọn `PAYMENT_REVIEW_AFTER_HOURS` theo lịch vận hành thật của shop. Nhân viên dùng bộ lọc “Chuyển khoản cần rà soát”, kiểm tra ngân hàng/Zalo và ghi chú; không giải phóng hàng chỉ vì vượt số giờ. Khi chưa cấu hình ngưỡng, dùng bộ lọc VietQR/pending, ngày đặt và sắp xếp cũ nhất. Shop cần bố trí người rà soát định kỳ trước khi nhận chuyển khoản để tránh đơn giữ tồn vô hạn. Tiền nhận sau khi đơn hủy phải đối soát thủ công; không tự mở lại/hoàn tiền. Không hiển thị countdown hoặc cam kết thời gian xác minh chưa được shop chấp thuận.

## Triển khai và trạng thái migration

Đã áp dụng và kiểm thử migration trên PostgreSQL 17 **cách ly tại loopback**. Ngày 06/12/2026, sau khi xác định lỗi đặt VietQR do staging thiếu RPC mới (`PGRST202`), đã rehearsal lại rồi **áp dụng migration `20261206070852` lên Cloud staging** bằng `npm run db:orders:apply`. Đã xác minh schema cache REST nhận chữ ký mới và tạo đơn bằng service role trong giao dịch có rollback: tài khoản nhận, số tiền, tham chiếu, idempotency và trừ tồn kho một lần đều đúng. Không lưu đơn thử, không gửi email hoặc chuyển tiền thật. Production và triển khai web không được thay đổi trong lần sửa này.

Đối với môi trường staging mới chưa có migration, sau khi review và điền cấu hình thực:

```sh
npm run db:orders:plan
# Sau khi đã review kế hoạch và có quyền triển khai:
npm run db:orders:apply
```

Lệnh operator hiện có chỉ chấp nhận staging đã cấu hình đúng project ref và TLS; không dùng credential chủ database trong runtime web. Production dùng quy trình migration đã được chủ dự án phê duyệt. Áp dụng migration trước khi triển khai ứng dụng mới. Không reset remote database. `artifacts/database/order-migration-plan.json` chứa hash của migration đã rehearsal và kiểm tra quyền. `order-migration-apply.json` ghi nhận áp dụng thành công; `vietqr-staging-checkout-verification.json` ghi nhận kiểm tra tạo đơn có rollback.

Khi cần bật VNPay về sau: hoàn tất merchant verification, audit lại giao dịch đang bay ở **đúng** môi trường, triển khai gateway/khởi tạo/signature verification/return/IPN có kiểm tra số tiền và idempotency, migration bổ sung nếu cần, rồi mới mở whitelist máy chủ và UI. Đổi `paymentPolicy.vnpay` sang true đơn thuần **không đủ**, vì kho hiện tại không có gateway và RPC checkout vẫn từ chối phương thức này. Không chuyển đổi đơn cũ thành bank transfer hoặc chấp nhận callback không xác thực.

## Các tệp chính

| Phần | Tệp |
| --- | --- |
| Chính sách/cấu hình và URL ảnh | `src/lib/server/payment-config.ts`, `src/lib/payments/vietqr.ts`, `src/lib/server/vietqr-image.ts`, `.env.example` |
| API checkout / tra cứu / báo / PNG | `src/app/api/checkout/{route.ts,context/route.ts}`, `src/lib/server/order-route.ts`, `src/app/api/orders/payment/{report,qr}/route.ts` |
| UI checkout và thanh toán | `src/components/shopping/{checkout-page,order-pages,bank-transfer-payment,payment-instructions}.tsx`, `vietqr.css`, storefront layout, `src/data/shopping/config.ts` |
| UI và API Admin | `src/components/admin/orders/{order-actions,order-list,order-detail}.tsx`, `src/lib/admin/orders/{model,queries}.ts`, admin order/export routes |
| Email và kiểu database | `src/lib/email/templates/{order-confirmation,order-status}.ts`, `src/lib/email/send-email.ts`, `src/lib/checkout-client.ts`, `src/lib/supabase/database.types.ts` |
| Migration/operator | migration ở trên, `scripts/database/order-migrations.mjs`, `scripts/apply-order-migration.mjs` |
| Kiểm thử | `tests/vietqr.test.mjs`, `tests/vietqr/`, `scripts/validate-vietqr.mjs`, `scripts/database/test-vietqr.mjs`, harness Admin hiện có, `tests/email.test.mjs` |

## Kiểm chứng

Kết quả thực tế của lượt chạy cuối:

| Kiểm tra | Kết quả |
| --- | --- |
| `npm test` | **90/90** unit test, gồm kiểm tra thông báo an toàn khi thiếu RPC |
| `npm run typecheck` | Thành công |
| `npm run lint` | 0 lỗi; 3 warning có sẵn ở homepage / product preview / product table |
| `npm run build` với distDir cách ly | Thành công; gồm hai payment API mới |
| Harness OMS SQL (`scripts/test-admin-orders.mjs`) | **74/74**, gồm quyền, số tiền, cấu hình, báo chuyển khoản, outbox, lọc/export, hủy và các race xác nhận/phát lại/trùng mã |
| Harness Admin component + route + SQL | **13/13**, gồm dialog kết hợp, phục hồi sai lệch số tiền, P0/P1 và axe |
| `npm run test:payments:browser` | **6/6**, QR thật từ provider, PNG, clipboard, Zalo, báo/refresh, lỗi provider, paid/cancelled; 1440/768/390/360px và axe A/AA |
| Nâng cấp P0/P1/VietQR trên DB tạm riêng | **5/5**, bảo toàn từng giá trị của đơn COD/chuyển khoản lịch sử |
| Supabase advisors trên DB local | 0 phát hiện security; 7 cảnh báo hiệu năng `auth_rls_initplan` ở các policy cũ |
| Cloud staging migration và checkout | Rehearsal thành công, đã áp dụng migration; REST nhận RPC mới; tạo đơn đúng và rollback toàn bộ đơn thử |
| Giải mã độc lập QR provider | macOS Vision xác nhận BIN, tài khoản, `27000` VND và toàn bộ tham chiếu 22 ký tự của fixture công khai |

Harness trình bày cũ `scripts/validate-admin-order-list.mjs` cũng được thử và dừng tại kỳ vọng 6 tiêu đề cột; P1 hiện có thêm ô chọn hàng nên trả 7 ô. Tệp harness đó được giữ nguyên. Harness Admin có database ở trên đã kiểm tra chọn hàng P1, các cột, thao tác và responsive thành công.

`npm run test:db` (suite nền có pgTAP) được thử nhưng bị chặn vì PostgreSQL Homebrew không cài extension `pgtap`. Không ghi nhận suite này là đã pass. Các bài kiểm tra quyền/RLS/thanh toán liên quan được thực thi bằng SQL integration harness 74 bài ở trên; `supabase/tests/security.test.sql` đã cập nhật theo signature RPC mới nhưng chưa chạy bằng pgTAP trong môi trường này.

Kết quả/màn hình nằm ở `artifacts/database/{admin-orders,order-p1-upgrade,order-migration-plan,vietqr-advisors}.json`, `artifacts/vietqr/` và screenshot Admin hiện có. Các bài browser dùng component/route thực với adapter cho routing/session; các chuyển trạng thái quan trọng chạy trên RPC Postgres thật tại localhost. Browser khách dùng tài khoản nhận từ ví dụ công khai của provider, không phải cấu hình shop chưa được cung cấp. Không coi đây là kiểm thử production, Supabase Auth hosted, ứng dụng ngân hàng thực hoặc gửi Zalo/Resend thực. Không thực hiện chuyển tiền thật.

Staging đã áp dụng migration và có cấu hình đúng định dạng. Khi triển khai production vẫn cần đối chiếu tên chủ tài khoản/Zalo thực tế, áp dụng migration và triển khai theo quy trình của dự án. Shop cũng cần chọn lịch rà soát tồn kho/đơn chưa trả tiền; chưa có tự động đối soát hoặc hoàn tiền.


## Danh sách thay đổi đầy đủ

Các tệp nguồn/tài liệu/kiểm thử được sửa:

```text
.env.example
docs/admin-orders.md
package.json
scripts/apply-order-migration.mjs
scripts/database/order-migrations.mjs
scripts/test-admin-orders.mjs
scripts/test-order-p1-upgrade.mjs
scripts/validate-admin-orders.mjs
src/app/(storefront)/layout.tsx
src/app/api/admin/orders/export/route.ts
src/app/api/admin/orders/route.ts
src/app/api/checkout/context/route.ts
src/app/api/checkout/route.ts
src/components/admin/orders/order-actions.tsx
src/components/admin/orders/order-detail.tsx
src/components/admin/orders/order-list.tsx
src/components/shopping/checkout-page.tsx
src/components/shopping/order-pages.tsx
src/data/shopping/config.ts
src/lib/admin/orders/model.ts
src/lib/admin/orders/queries.ts
src/lib/checkout-client.ts
src/lib/email/send-email.ts
src/lib/email/templates/order-confirmation.ts
src/lib/email/templates/order-status.ts
src/lib/server/order-route.ts
src/lib/server/security.ts
src/lib/supabase/database.types.ts
supabase/tests/security.test.sql
tests/email.test.mjs
```

Các tệp mới:

```text
docs/vietqr-payments.md
scripts/database/test-vietqr.mjs
scripts/validate-vietqr.mjs
src/app/api/orders/payment/qr/route.ts
src/app/api/orders/payment/report/route.ts
src/components/shopping/bank-transfer-payment.tsx
src/components/shopping/payment-instructions.tsx
src/components/shopping/vietqr.css
src/lib/payments/vietqr.ts
src/lib/server/payment-config.ts
src/lib/server/vietqr-image.ts
supabase/migrations/20261206070852_manual_vietqr_bank_transfer.sql
tests/vietqr.test.mjs
tests/vietqr/browser-entry.tsx
tests/vietqr/storefront.ts
```

Các JSON kết quả và PNG chứng minh trong `artifacts/database/`, `artifacts/admin-orders/`, `artifacts/vietqr/` được tạo/cập nhật từ các lượt chạy đã mô tả; không chứa customer data thật.
