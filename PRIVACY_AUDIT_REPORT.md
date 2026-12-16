# VOLT STORE | Báo cáo kiểm tra bảo vệ dữ liệu cá nhân

**Ngày rà soát 15/12/2026 · Mốc mã nguồn `e0d5c6f` · Phạm vi Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP**

**Ưu tiên ngay** — Nếu đang nhận ảnh giao dịch qua Zalo, hướng dẫn nhân viên ưu tiên đối soát bằng mã và số tiền, ngừng yêu cầu ảnh đầy đủ trong lúc xác minh quy trình bảo vệ. Đồng thời xác định ngày bắt đầu xử lý và chuyển dữ liệu để kiểm tra hạn hồ sơ. Chưa có bằng chứng về sự cố hay căn cứ kết luận vi phạm pháp luật.

## 1. Cơ sở và giới hạn

- Kiểm kê cây Git, rà theo luồng từ giao diện qua Next.js, API, thư viện, quyền SQL, lưu trữ và dịch vụ ngoài. Phạm vi gồm 316 tệp trong `src` (294 TS/TSX, 31 Route Handlers trong `src/app/api`), callback, proxy, 30 migration, kiểm thử, script vận hành, workflow, cấu hình công khai, tài liệu và phụ thuộc liên quan. Tìm theo điểm thu thập, nơi đọc/ghi, đích truyền, cache, log và quyền. Đọc sâu các đoạn liên quan, không xác nhận từng dòng mã không xử lý dữ liệu.
- Chỉ kiểm tra tĩnh. Không chạy app, test, script, migration, truy vấn, đăng nhập, kiểm thử xâm nhập hay thao tác trên production. Không mở cấu hình bí mật, dữ liệu khách hàng, nội dung log, ảnh, báo cáo chạy thử trong `artifacts` hay bản build. Chỉ dùng danh mục tệp cho hiện vật đó. Không lấy ví dụ từ dữ liệu thật. Cấu hình cloud và tình trạng áp dụng migration chưa được xác nhận.
- Đường dẫn tính từ gốc repo, số sau dấu `:` là dòng tại mốc trên. Các tên bảng không ghi schema thuộc `public`. Trong bảng kiểm kê, ký hiệu SQL được giải nghĩa ở mục 2. Mỗi phát hiện dùng đường dẫn đầy đủ.
- **Đã đáp ứng** nghĩa là có bằng chứng cho biện pháp cụ thể trong mã. **Chưa đáp ứng** nghĩa là có khoảng trống so với mục tiêu kiểm soát được nêu. **Chưa đủ thông tin để kết luận** áp dụng khi phụ thuộc thực tế sử dụng hoặc tư cách pháp lý. **Cần kiểm tra thủ công** chỉ rõ bằng chứng ngoài mã cần đối chiếu. Một luồng có thể có cả biện pháp tốt và việc còn mở.
- **P0** cần quyết định giảm rủi ro ngay. **P1** cần xử lý sớm, ưu tiên trước mở rộng vận hành. **P2** cần cải thiện theo kế hoạch. Đây là mức ưu tiên nội bộ dựa trên độ nhạy, phạm vi và khả năng thu hồi. Ước lượng theo ngày công, gồm cả rà soát và kiểm tra lại. Thời hạn pháp luật nếu đến trước luôn được ưu tiên.

### Nguồn chính thức và cách áp dụng

| Ký hiệu | Văn bản đối chiếu | Điểm dùng trong báo cáo |
|---|---|---|
| L | [Luật 91/2025/QH15, Công báo 971 + 972](https://congbao.chinhphu.vn/van-ban/luat-so-91-2025-qh15-45578/57730.htm) | Điều 2–4, 9–11, 13–17, 19–25, 30, 33, 37–39. Hiệu lực 01/01/2026. |
| N | [Nghị định 356/2025/NĐ-CP](https://chinhphu.vn/?classid=0&docid=216387&pageid=27160) và [toàn văn Công báo 18](https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/cong-bao-so-18-ngay-18-01-46924signed-1768637757042330005940.pdf) | Điều 3–7, 12–14, 17–20, 28, 41–42. Hiệu lực 01/01/2026. |
| S | [Nghị định 392/2026/NĐ-CP, Công báo 566, tr. 77–81](https://congbaocdn.chinhphu.vn/180507251028987904/2026/10/30/470847-1793260356_v1_1793322377_signed.pdf#page=31) | Điều 42–45 sửa N Điều 17–20. Điều 48 và khoản 3 Điều 49 quy định hiệu lực 15/11/2026 và chuyển tiếp đối với hồ sơ đã tiếp nhận trước mốc này. |

Dùng L Điều 9, 11 làm điểm xuất phát. Với phần thực sự cần để thực hiện thỏa thuận của chính chủ thể, kiểm tra L Điều 19 khoản 1 điểm d và cơ chế giám sát tại khoản 2. Cần chứng minh phạm vi, trách nhiệm, đánh giá định kỳ và tiếp nhận phản ánh. Đánh giá riêng người nhận hàng khác người mua, chủ hộp thư, người trong ảnh và hoạt động tùy chọn. Không suy ra đồng ý cho mọi mục đích từ việc mua hàng hoặc đăng nhập. Không áp dụng tự động nghĩa vụ dành riêng cho nền tảng mạng xã hội, truyền thông trực tuyến tại L Điều 29 cho cửa hàng.

## 2. Kiểm kê dữ liệu

**CB** là dữ liệu cơ bản theo N Điều 3, kể cả thông tin liên kết được với cá nhân nếu không thuộc Điều 4. **NC** là dữ liệu nhạy cảm theo N Điều 4. **NC?** cần xét nội dung hoặc cách dùng, nên bảo vệ thận trọng trong khi phân loại. Mã ngẫu nhiên, mã băm và dữ liệu tách tên vẫn có thể liên kết lại. Địa chỉ giao hàng khác dữ liệu định vị. Ảnh thông thường thuộc CB, chưa thấy xử lý sinh trắc học. Giá trị đơn hàng bán lẻ tự thân chưa đủ để xếp là lịch sử tài khoản ngân hàng.

| Ký hiệu SQL | Tệp |
|---|---|
| B | `supabase/migrations/20261201073407_baseline.sql` |
| C | `supabase/migrations/20261201073410_secure_checkout.sql` |
| R | `supabase/migrations/20261202093616_rbac_foundation.sql` |
| A | `supabase/migrations/20261202110448_admin_portal_foundation.sql` |
| O | `supabase/migrations/20261205064231_admin_order_management.sql` |
| E | `supabase/migrations/20261205110605_admin_order_operations_p1.sql` |
| Q | `supabase/migrations/20261206070852_manual_vietqr_bank_transfer.sql` |
| T | `supabase/migrations/20261206140726_product_sourcing_p0.sql` |
| V | `supabase/migrations/20261214130000_checkout_vouchers.sql` |

DLCN là dữ liệu cá nhân.

### Dữ liệu theo nguồn, mục đích, nơi lưu và bên tiếp nhận

Máy chủ ứng dụng xử lý yêu cầu web, có thể là Vercel nếu triển khai tại đó. Các bảng dưới đây nằm trong PostgreSQL của Supabase theo thiết kế. Các bên ngoài khác và điều kiện nhận dữ liệu được tách ở mục 3.

| Nguồn và dữ liệu | Phân loại và mục đích | Nơi lưu, bên nhận và bằng chứng |
|---|---|---|
| Google OAuth, khách và nhân viên. ID người dùng, email, tên, URL ảnh đại diện, thông tin phiên, mã trao đổi tạm, đường dẫn trở về | CB, thông tin xác thực cần giữ bí mật. Đăng nhập và hiển thị danh tính | Google, Supabase Auth (`auth.users`), cookie SSR, bộ nhớ trình duyệt. `src/components/auth/google-sign-in.tsx:15-25`, `src/app/auth/callback/route.ts:7-30`, `src/lib/auth/server.ts:9-41`. Không thấy app thu mật khẩu Google. |
| Hồ sơ nhập hoặc điền sẵn. ID, tên, điện thoại, địa chỉ, thời gian tạo | CB, liên hệ và điền thông tin giao hàng | `profiles` B:168-174, `src/app/api/account/profile/route.ts:14-31`, `src/app/(storefront)/checkout/page.tsx:8-13`, `src/app/(storefront)/sourcing/page.tsx:54-62`. Email từ Auth. |
| Trình duyệt và proxy. IP từ header tin cậy, cookie khách, thời điểm cấp, băm phiên, nhóm thao tác, cửa sổ và số lần, khóa chống lặp, băm yêu cầu và bằng chứng tra đơn | CB khi liên kết, bảo vệ phiên, chống lạm dụng, tra đơn và tránh tạo trùng | IP thô được đọc để tạo HMAC. `private.rate_limits`, `private.checkout_requests`, `orders`, cookie, bộ nhớ React. C:3-24, V:230-247, `src/lib/server/security.ts:100-194`, `src/components/storefront-interactions.tsx:93,453-455`. Log IP thô của hạ tầng chưa rõ. |
| Từ khóa tìm, nguồn điều hướng, bộ lọc, trang, lịch sử tối đa 8 ID sản phẩm, giỏ gồm ID, số lượng và lựa chọn, nguồn và ID checkout, mã đơn vừa tạo | CB nếu liên kết. Lịch sử theo dõi hành vi gắn với người dùng cần đánh giá NC theo N Điều 4 khoản 1 điểm l. Gợi ý, tìm kiếm, duy trì giỏ | URL, lịch sử trình duyệt, API và RPC tìm kiếm, `localStorage` cho giỏ và lượt xem, `sessionStorage` cho checkout và mã đơn. `src/components/sourcing/search.tsx:22-23,55-56,86-89`, `src/app/api/search/route.ts:6-24`, `src/lib/shopping.ts:114-123,154-161`, `src/components/product-detail/recently-viewed-products.tsx:21-56`, `src/components/shopping/checkout-page.tsx:370-378`. Không thấy đồng bộ danh sách vừa xem lên máy chủ. |
| Khách đăng nhập lưu/bỏ yêu thích, đánh giá gồm ID người, sản phẩm, điểm, bình luận, thời gian và trạng thái duyệt | CB, NC? nếu theo dõi hành vi hoặc nội dung tự tiết lộ. Lưu lựa chọn và công bố đánh giá | `favorites` và `reviews` B:176-193. `src/app/api/favorites/route.ts:11-25,35-61`, `src/app/api/reviews/route.ts:10-36`, `src/lib/catalog/queries.ts:257-262`. Có API nhận đánh giá, chưa thấy UI gọi API gửi. Khách xem được nội dung đã duyệt. |
| Người mua có hoặc không có tài khoản, người nhận. Họ tên, điện thoại, email tùy chọn, tỉnh/thành hoặc vùng giao, phường/xã, địa chỉ, ghi chú, phương thức giao và trả tiền, mã đơn, ID, thời gian, trạng thái, lý do hủy, dòng hàng, SKU, biến thể, ảnh, số lượng, giá, phí, giảm giá, tổng | CB, NC? trong ghi chú. Báo giá, giao hàng, hỗ trợ và quản lý đơn | `orders`, `order_items` B:133-165, O:1-18, V:229-247. `src/lib/checkout-client.ts:104-128`, `src/components/shopping/checkout-page.tsx:341-359`. Nhân viên, email nếu nhập, bản in, Excel và bên vận chuyển nếu bàn giao. |
| Voucher do admin gán. Tra cứu bằng email, tên hồ sơ, ID người, mã ưu đãi, gán/thu hồi, trạng thái sử dụng, đơn liên kết | CB, kiểm tra điều kiện và chống dùng lại | `private.voucher_assignments`, `private.voucher_redemptions`, `admin_audit_logs`, Auth và hồ sơ. V:18-31,237-239,290-294,315-334,381-395. |
| Chuyển khoản. Ngân hàng, tài khoản và tên bên nhận, liên kết Zalo cấu hình, mã tham chiếu ngẫu nhiên, số tiền, báo đã chuyển, trạng thái, thời điểm giao dịch, mã giao dịch, nội dung xác minh, người xác nhận | CB nếu định danh cá nhân. NC? với dữ liệu trích từ lịch sử ngân hàng theo N Điều 4 khoản 1 điểm k. Đối soát | `orders`, `order_payment_confirmations` O:39-53, Q:54-55,66-89,127-150. VietQR nhận một phần, ngân hàng qua hành động khách, Zalo nếu gửi. Ảnh có lịch sử giao dịch là NC, có thể kèm số dư và bên khác. Chưa thấy endpoint lưu ảnh giao dịch. |
| Kho và vận chuyển. Kiểm đếm, sai lệch, ghi chú, hình thức giao, đơn vị, mã và URL vận đơn, dự kiến giao, bàn giao, nhân viên, mốc xử lý | CB, NC? trong ghi chú. Đóng gói, giao hàng, tra cứu | `order_item_packing_checks`, `order_shipments`, `orders` E:3-36. Email và liên kết ngoài khi mở. `src/components/shopping/order-pages.tsx:366-376`. |
| Thư giao dịch. Địa chỉ email, tên, thông tin nhận hàng, chi tiết mua, phương thức, trạng thái, lý do, vận đơn tùy mẫu. Lần thử, lỗi, ID nhà cung cấp, thời điểm, dữ liệu dựng thư | CB, thông báo đơn và thử gửi lại | Resend, hộp thư người nhận. Thư tiếp nhận gọi trực tiếp sau checkout. Thư trạng thái qua `order_email_outbox` E:47-69, `src/lib/server/order-email.ts:24-47`, `src/lib/server/order-email-worker.ts:59-123`, `src/lib/email/templates/order-status.ts:46-116`. |
| Yêu cầu tìm linh kiện. Khách hoặc thành viên nhập tên, số Zalo, email tùy chọn, sản phẩm, mô tả, link, số lượng, ngân sách, yêu cầu khác. Hệ thống bổ sung ID, phiên, nguồn, từ khóa, mã yêu cầu, người phụ trách, tiến độ, thời điểm | CB, NC? trong nội dung hoặc lịch sử tìm kiếm. Tìm nguồn, báo giá, tư vấn Zalo | `sourcing_upload_intents` gồm bản nhập và băm, `sourcing_requests`, `sourcing_notification_events` chứa mã và liên kết. T:15-45,72-76,169-176. `src/components/sourcing/request-form.tsx:62-78,237-275,494-516`, `src/app/api/sourcing/route.ts:51-66,119-132`. Khóa tiếp tục lưu trong `sessionStorage`. |
| Ảnh tham khảo, tên tệp gốc, kích thước trước/sau, loại, chiều ảnh, thứ tự, đường dẫn, mốc tải | CB nếu nhận diện người. NC? nếu có giấy tờ thuộc danh mục, bí mật riêng tư, thông tin sức khỏe hoặc giao dịch | T:46-54, `sourcing_request_images`, Storage `sourcing-request-images`, ảnh xem trước trong trình duyệt. `src/app/api/sourcing/uploads/route.ts:52-82`. |
| Nhân viên và sự kiện. ID, tên lưu tại thời điểm thao tác, vai trò, người gán, thời gian, phân công, ghi chú, lý do, trạng thái trước/sau, hành động, đối tượng, metadata, dấu vết chống lặp, phạm vi và số lượng xuất | CB, NC? nếu ghi nội dung nhạy cảm hoặc dùng để theo dõi hành vi. Phân quyền, vận hành và kiểm toán | `user_roles` R:20-34, `admin_audit_logs` A:84-100, `order_notes`, `order_activity_logs` O:19-38, `order_export_logs` E:70-77, `sourcing_request_notes`, `sourcing_request_activity` T:56-69. Bản sao trên thiết bị admin, máy in, log công cụ nếu sử dụng. |
| Nội dung do quản trị viên tải lên. Ảnh sản phẩm, ảnh bìa, PDF, văn bản, liên kết và siêu dữ liệu tệp | Chỉ là DLCN nếu có thông tin về cá nhân. Đăng nội dung cửa hàng | Storage công khai, bài viết và catalog. `src/app/api/admin/media/route.ts:61-94`, `src/app/api/admin/articles/route.ts:156-201`. Người có URL có thể là bên nhận. |
| Tùy chọn đóng thông báo, thu gọn thanh bên, tìm kiếm quản trị | Chủ yếu trạng thái giao diện. Từ khóa quản trị có thể chứa CB | `sessionStorage`, `localStorage` và bộ nhớ truy vấn. `src/components/grand-opening/grand-opening-welcome.tsx:17-30`, `src/components/admin/admin-shell.tsx:30-35`, `src/components/admin/orders/order-list.tsx:85-109,305-314`, `src/components/admin/sourcing/request-list.tsx:39-50`. |

**Giới hạn chức năng đã xác minh**

- Cấu hình chỉ cho COD và chuyển khoản nếu có cấu hình ngân hàng hợp lệ, VNPay và online bị tắt (`src/lib/server/payment-config.ts:4-28`). Trước khi đặt hàng, báo giá có thể chuyển ID biến thể, số lượng, mã ưu đãi, cách giao và thành phố (`src/lib/checkout-client.ts:90-97`).

- Không tìm thấy luồng preorder độc lập. `src/components/admin/sourcing/request-detail.tsx:346-347` mô tả thỏa thuận qua Zalo, `supabase/migrations/20261206140726_product_sourcing_p0.sql:3-4,169-177` tạo yêu cầu riêng. Trạng thái chấp nhận báo giá không chứng minh khách đã đồng ý xử lý dữ liệu. Nếu có đặt trước qua chat, cần kiểm tra biểu mẫu và quy trình ngoài web.
- Hóa đơn VAT chỉ mô phỏng, có trường công ty, mã số thuế, địa chỉ, email. UI vô hiệu hóa với dữ liệu thật, SQL từ chối bật hóa đơn (`src/components/shopping/checkout-page.tsx:667-688`, V:187). Mã mô phỏng lưu tối đa 50 đơn cục bộ, không thấy chuyển thông tin người nhận vào hàm tạo bản chụp đơn (`src/lib/mock-shopping-service.ts:104-109,117-135,178-185`, `src/lib/supabase/env.ts:32-41`).
- Chưa thấy nơi dựng `NewsletterSection` hoặc luồng đăng ký marketing. Nếu bật nguyên trạng, form GET có thể đưa email vào URL (`src/components/newsletter-section.tsx:12-15`). API thử email chỉ cho phát triển loopback ngoài Vercel, vẫn có thể gửi địa chỉ thử qua Resend (`src/app/api/email/test/route.ts:25-56`).
- Không thấy tích hợp GA/GTM, Meta Pixel, Vercel Analytics, session replay hay SDK quảng cáo trong mã rà soát. Vẫn có lịch sử xem, từ khóa, yêu thích và cookie. Thiết lập analytics, theo dõi mở thư/nhấp và log ngoài mã cần xác minh.

## 3. Bản đồ chuyển dữ liệu và kiểm tra xuyên biên giới

**Chưa xác định region production cho bất kỳ dịch vụ nào từ bằng chứng đã kiểm tra.** Xét cả nơi đặt máy chủ, dịch vụ cloud của nhà cung cấp ở nước ngoài, pháp nhân tiếp nhận, nền tảng xử lý và truy cập từ nước ngoài theo L Điều 20 khoản 1, N Điều 17. Tên miền, thương hiệu và múi giờ SQL không xác định được các yếu tố này. Việc sử dụng dịch vụ nước ngoài tự nó không chứng minh vi phạm.

| Luồng và bằng chứng | Dữ liệu có thể đi ra nước ngoài | Xác minh thủ công |
|---|---|---|
| Trình duyệt → máy chủ Next.js. Tài liệu nêu Vercel staging (`docs/database-environments.md:8-11`). Proxy, Server Components, Route Handlers và tác vụ `after` tại `src/proxy.ts:4-28`, `src/app/(storefront)/checkout/page.tsx:8-13`, `src/app/api/checkout/route.ts:24-75`. Không tìm thấy chỉ thị `use server` cho Server Actions. | Nếu dùng Vercel, có thể xử lý IP, header, cookie, URL, callback, biểu mẫu, ảnh trước khi chuyển đổi, trả dữ liệu tài khoản, đơn và Excel. Xử lý trong bộ nhớ khác ghi toàn bộ payload vào log. | Xác minh host production, CDN/edge, Functions, log, bộ nhớ đệm, preview, chuyển tiếp log, hỗ trợ và nhà thầu phụ. |
| Trình duyệt ↔ Google ↔ Supabase Auth ↔ app. `src/components/auth/google-sign-in.tsx:15-25`, `src/app/auth/callback/route.ts:7-30`, `src/components/auth/customer-identity.tsx:4-8` | Thông tin yêu cầu xác thực, URL chuyển hướng, danh tính, metadata và phiên theo từng chặng. Trình duyệt tải ảnh từ Google khi có, có thể lộ IP và thông tin thiết bị, có `no-referrer`. Không thấy gửi địa chỉ giao hàng cho Google OAuth. | Đối chiếu phạm vi OAuth thực cấp, URL cho phép, nhật ký Auth, bên có quyền truy cập và vị trí xử lý. |
| App ↔ Supabase Database và Auth. `src/lib/supabase/server.ts:8-31,33-82`, `src/app/api/checkout/quote/route.ts:12-22`, `src/app/api/search/route.ts:6-24` | Hầu hết dữ liệu mục 2 trên máy chủ, truy vấn, mã liên kết, bản sao và backup nếu có. Từ khóa đến RPC dù chưa tạo yêu cầu. | Region từng dự án, replica, backup, phục hồi, kết nối quản trị, nhật ký SQL và truy cập hỗ trợ. |
| App → Supabase Storage và trình duyệt → Storage sau redirect. `src/app/api/sourcing/uploads/route.ts:52-82`, `src/app/api/sourcing/images/[id]/route.ts:18-49` | WebP, đường dẫn, yêu cầu tải và IP thiết bị. Tên tệp gốc ghi trong DB. Ảnh công khai, tài liệu và ảnh riêng có chính sách khác nhau. | Bucket thực tế, CDN/cache, sao lưu, quyền nhà cung cấp và thời hạn lưu URL trong log. |
| Máy chủ → Resend → máy chủ thư người nhận. `src/lib/email/send-email.ts:18-60`, `src/lib/server/order-email.ts:24-47`, `src/lib/server/order-email-worker.ts:89-109` | Địa chỉ gửi, nhận, địa chỉ trả lời nếu cấu hình, nội dung thư, dữ liệu đơn tùy mẫu, khóa chống gửi lặp, thẻ loại thư. Hộp thư khách tạo thêm bản sao. | Khu vực gửi và lưu nội dung, sự kiện giao thư, theo dõi, nhà thầu phụ, xóa và xử lý thư thất bại. |
| Máy chủ → `img.vietqr.io`. `src/lib/payments/vietqr.ts:27-48`, `src/lib/server/vietqr-image.ts:5-15` | BIN, số và tên tài khoản nhận, số tiền, tham chiếu trong URL. Bên tạo QR nhận yêu cầu máy chủ. Không thấy tên khách, số điện thoại, địa chỉ, ảnh biên lai hay tài khoản người trả trong yêu cầu này. | Pháp nhân, nơi xử lý và log URL, tài khoản nhận của tổ chức hay cá nhân. Đánh giá ngoại lệ thanh toán theo đúng hoạt động. |
| Khách → ứng dụng ngân hàng hoặc Zalo → nhân viên. `src/components/shopping/bank-transfer-payment.tsx:120-125,315-331`, `src/components/sourcing/shared.tsx:51-66` | Người dùng mở liên kết, tự sao chép/gửi mã đơn, tiền, tham chiếu, ảnh hoặc trao đổi tìm hàng. Không thấy hệ thống tự gửi ảnh qua API Zalo hay lấy sao kê ngân hàng. | Tài khoản doanh nghiệp, nhân viên, thiết bị đồng bộ, backup chat và việc chuyển tiếp cho nhà cung cấp hàng. Chưa xác định đường truyền xuyên biên giới. |
| Đơn vị giao nhận, trang tham khảo. `src/components/shopping/order-pages.tsx:366-376`, `src/components/sourcing/request-details.tsx:40-49`, E:21-36 | Mã vận đơn, tham số URL và IP khi mở liên kết. Tên, số điện thoại và địa chỉ nếu giao phiếu cho đối tác. Chưa thấy API tự đẩy đơn cho hãng vận chuyển. | Danh sách đối tác, kênh bàn giao, nội dung chuyển, quốc gia, nghĩa vụ xóa. |
| Vận hành và CI. `.github/workflows/database-migrations.yml:16-42`, `scripts/copy-staging-catalog.mjs:18,47-53`, `scripts/sync-locations.mjs:4-5`, `src/lib/locations.ts:44-66` | Có GitHub Actions quản lý migration. Script sao chép theo danh sách catalog không gồm đơn và hồ sơ. Dữ liệu địa giới tải từ provinces.open-api.vn khi đồng bộ, trình duyệt đọc JSON cùng website. Chưa có bằng chứng dịch vụ địa giới nhận địa chỉ khách. | Kiểm tra runner, quyền kho, log, hiện vật thử và tệp catalog có thông tin cá nhân hay không. |

### Cách quyết định nghĩa vụ hồ sơ

1. Chốt bên quyết định mục đích và phương tiện, bên xử lý, bên thứ ba theo từng luồng. Giả định làm việc là đơn vị vận hành cửa hàng quyết định mục đích bán hàng. Xác nhận bằng hồ sơ pháp nhân và hợp đồng.
2. Xét riêng đánh giá tác động xử lý (L Điều 21, N Điều 19) và chuyển xuyên biên giới (L Điều 20, N Điều 17–18). Khi thuộc diện, lập và giữ sẵn hồ sơ, nộp cơ quan chuyên trách thuộc Bộ Công an trong **60 ngày từ lần đầu xử lý hoặc lần đầu chuyển tương ứng**. Mẫu kèm theo lần lượt 02a/02b và 01a/01b. Ngày commit không phải ngày khởi tính. Bên xử lý còn phải xét thỏa thuận theo L Điều 21 khoản 3.
3. Kiểm tra ngoại lệ chuyển tại L Điều 20 khoản 6 và N Điều 17 khoản 3, nhất là tự chuyển, lưu dữ liệu lao động của chính đơn vị trên cloud, thanh toán hoặc hậu cần cụ thể. Không suy rộng ngoại lệ sang toàn bộ Auth, DB, email và hosting. Kiểm tra riêng quy mô tại mục 6.
4. Theo L Điều 22 và N Điều 20, rà theo chu kỳ 6 tháng từ lần đầu nộp khi đổi mục đích hoặc bên tham gia. Các trường hợp phải cập nhật ngay có hạn 10 ngày, gồm tổ chức lại, thay đổi nhà cung cấp dịch vụ bảo vệ dữ liệu hoặc ngành nghề liên quan theo quy định. Dùng mẫu 03a/03b. Áp dụng S Điều 43–45 cho thủ tục mới, kiểm tra chuyển tiếp S Điều 49 khoản 3 và hồ sơ cũ theo L Điều 39 trước khi nộp lại.

## 4. Biện pháp đã đáp ứng trong mã

| Kiểm soát | Bằng chứng và phạm vi |
|---|---|
| Xác thực và điều hướng | Trao đổi mã, kiểm tra người dùng qua Auth, lọc đường dẫn về cùng site. `src/app/auth/callback/route.ts:7-30`, `src/lib/auth/navigation.ts:4-28`. API cập nhật hồ sơ giới hạn trường và gắn đúng ID tại `src/app/api/account/profile/route.ts:8-31`. |
| RLS và quyền cột | B:234-238,257-266 bật RLS và giới hạn chủ sở hữu. Đã xét thay đổi sau baseline. `supabase/migrations/20261201073408_catalog_v2.sql:91-104,145-149,159-168` chặn ghi trực tiếp đơn/dòng hàng, giới hạn hồ sơ và yêu thích, đánh giá phải chưa duyệt khi gửi và không công khai ID tác giả qua quyền đọc cột. `supabase/migrations/20261201102828_publishing_hardening.sql:18-19` thu hẹp cột đơn. `supabase/tests/security.test.sql:6-15,23-34` mô tả kỳ vọng, chưa chạy. |
| Xem, sửa và tra đơn | `src/app/(storefront)/account/profile/page.tsx:10-18` và `src/lib/account/orders.ts:14-42` hỗ trợ hồ sơ và đơn của mình. Tra đơn dùng mã kèm tài khoản chủ đơn hoặc với đơn khách dùng phiên/bằng chứng khớp băm. C:124-130, Q:71-89, `src/lib/server/order-route.ts:12-62`. Có thể bỏ yêu thích. Hủy đơn khác xóa dữ liệu. |
| Giới hạn quyền admin | Kiểm tra danh tính hiện thời, quyền theo DB, chặn ghi trực tiếp vai trò. `src/lib/auth/authorization.ts:14-59`, R:31-58,104-115. O:87-106, E:96-99 bảo vệ bảng vận hành. T:78-95,231-232, `supabase/migrations/20261206154821_sourcing_actor_hardening.sql:3-18` kiểm tra quyền và trạng thái tài khoản cho sourcing. V:18-31,290-294 tách quyền voucher. |
| Service Role | `src/lib/supabase/env.ts:2-30` chặn khóa đặc quyền ở client. `src/lib/supabase/server.ts:1-5,33-82` dùng module chỉ ở server, đối chiếu dự án và HTTPS ngoài local, không duy trì phiên client đặc quyền. Checkout gắn tác nhân từ server, worker có xác thực riêng, API media kiểm tra quyền trước thao tác. `src/app/api/checkout/route.ts:24-51`, `src/app/api/internal/order-emails/route.ts:7-22`, `src/app/api/admin/media/route.ts:13-19,61-65`. Luồng đặc quyền phụ thuộc kiểm tra của server và RPC vì có thể vượt RLS. |
| Cookie, cache, giới hạn truy cập | Kiểm tra Origin, kích thước JSON, HMAC cho IP/phiên, cookie khách ký 30 ngày, HttpOnly, SameSite=Lax, Secure ngoài nhánh local. Header riêng tư, không lưu cache. `src/lib/server/security.ts:42-98,100-139,163-205`, `src/proxy.ts:8-23`. Cache admin trong RAM dọn khi đổi tài khoản/đăng xuất, thu gom truy vấn không hoạt động sau 15 phút. `src/components/admin/admin-query-provider.tsx:26-38,50-59`. Cache yêu thích và voucher được dọn tại `src/components/storefront-interactions.tsx:190-210`. |
| Ảnh riêng | T:91-95,182-187,231-232 quy định bucket riêng, rào quyền trực tiếp, kiểm tra người sở hữu hoặc quyền ảnh. Chuẩn hóa WebP, đường dẫn ngẫu nhiên, liên kết ký 60 giây và redirect riêng tư. `src/lib/sourcing/image-processing.ts:30-60`, `src/app/api/sourcing/uploads/route.ts:52-82`, `src/app/api/sourcing/images/[id]/route.ts:18-49`, `src/app/api/sourcing/staged-images/[id]/route.ts:28-45`. Thời hạn liên kết không xóa ảnh. |
| Giảm dữ liệu log và lưu trữ | Lỗi email chỉ ghi ID/mã lỗi thay cho nội dung thư, worker giới hạn mã lỗi và gọi dọn hàng đợi. `src/lib/server/order-email.ts:48-56`, `src/lib/server/order-email-worker.ts:23-35,109-123`. Chỉ bản ghi đã gửi hoặc lỗi quá 90 ngày thuộc diện dọn theo E:415-422. Bản nháp sourcing hết hạn sau 24 giờ, script có điều kiện thực thi và kiểm tra xóa ảnh trước khi xóa bản nháp, T:15-24,280-285, `scripts/cleanup-sourcing-uploads.mjs:39-75`. Lịch chạy chưa rõ. |

## 5. Các phát hiện và khuyến nghị

Điều luật là căn cứ đối chiếu theo rủi ro. Các giải pháp kỹ thuật là đề xuất để đạt mục tiêu. Không mặc định luật bắt buộc một kiểu nút, bảng dữ liệu, phương thức xác thực hay thời gian lưu chung. Không có thay đổi nào được triển khai.

### VS-01 · P0 · Ảnh giao dịch qua Zalo

- **Chưa đáp ứng** — Mẫu tin nêu mã đơn, số tiền, tham chiếu và hướng dẫn tự gửi ảnh. Chưa hướng dẫn che số dư, tài khoản người gửi, giao dịch khác hoặc thông tin bên thứ ba. Quy trình trong chat chưa xác minh. Cửa hàng đã có cách báo chuyển và xác minh thủ công.
- **Bằng chứng** — `src/components/shopping/bank-transfer-payment.tsx:120,315-331`, `src/lib/server/order-route.ts:34-45`, `supabase/migrations/20261206070852_manual_vietqr_bank_transfer.sql:75-89,127-150`.
- **Rủi ro** — Ảnh có thể chứa NC và được sao chép ngoài hệ thống, khó thu hồi sau đồng bộ. P0 do có lời mời gửi dữ liệu tài chính trực tiếp và có phương án ít dữ liệu hơn. Chưa biết có khách đã gửi hay chưa.
- **Căn cứ** — L Điều 3, 9, 11, 17, 19, 37. N Điều 4 khoản 1 điểm k và khoản 2, Điều 6 khoản 4, Điều 7 khi chuyển giao.
- **Đề xuất · 1–2 ngày công** — Ưu tiên mã tham chiếu và đối soát tại ngân hàng. Chỉ nhận ảnh khi thật sự cần, nêu rõ phần phải che, cơ sở xử lý và thời hạn. Kiểm tra tài khoản Zalo do cửa hàng kiểm soát, phân quyền, thiết bị, sao lưu, cấm chuyển tiếp tùy tiện, quy trình xóa có lưu bằng chứng. Nếu dựa vào đồng ý, thông báo tính nhạy cảm trước khi nhận.

### VS-02 · P1 · Thông báo, điều khoản và liên kết tại điểm thu thập

- **Chưa đáp ứng** — Login có liên kết đúng. Chính sách nêu Auth, hồ sơ, tìm linh kiện và liên hệ chung. Chân trang trỏ hai tài liệu về chính chân trang, nhóm liên hệ trỏ tới khu sản phẩm. Checkout chưa nêu cách dùng dữ liệu tại nút đặt. Thông báo sourcing có mục đích, Zalo và link nhưng thiếu từ khóa, bản nháp, tên tệp. Tuyên bố hồ sơ chỉ tài khoản tương ứng truy cập dễ gây hiểu sai vì quản trị voucher có thể tra tên và email.
- **Bằng chứng** — `src/app/(storefront)/privacy/page.tsx:3`, `src/app/(storefront)/terms/page.tsx:3`, `src/components/site-footer.tsx:43-51,71-74`, `src/app/(auth)/login/page.tsx:23-26`, `src/components/shopping/checkout-page.tsx:470-480,862-878`, `src/components/sourcing/request-form.tsx:494-516,559-576`, `supabase/migrations/20261214130000_checkout_vouchers.sql:315-334`.
- **Rủi ro** — Khách mua không đăng nhập khó biết bên kiểm soát, nơi gửi yêu cầu, bên nhận thư, vận chuyển, QR, lưu giữ và luồng ngoài Việt Nam. Người đặt hộ có thể cung cấp dữ liệu người khác mà chưa thông báo.
- **Căn cứ** — L Điều 3–4, 9, 11, 19, 37. N Điều 5–6.
- **Đề xuất · 2–3 ngày công** — Sửa đích liên kết, xác nhận đầu mối hoạt động, công bố pháp nhân, quyền và nghĩa vụ, mục đích, bên nhận, tiêu chí lưu/xóa, trường bắt buộc/tùy chọn. Đặt thông báo ngắn trước các bước gửi, có hướng dẫn cho đơn đặt hộ, bản nháp và ảnh. Tách điều khoản mua bán khỏi căn cứ xử lý.

### VS-03 · P1 · Căn cứ xử lý và bằng chứng đồng ý

- **Chưa đáp ứng** — Câu tiếp tục đăng nhập gộp hai tài liệu. Chưa thấy lưu được người, thời điểm, mục đích, nội dung, phiên bản và thay đổi lựa chọn cho các mục đích cần đồng ý. Phản hồi OAuth chỉ xác lập phiên. Đơn và yêu cầu có bằng chứng giao dịch riêng.
- **Bằng chứng** — `src/app/(auth)/login/page.tsx:23-26`, `src/app/auth/callback/route.ts:19-30`, `src/lib/checkout-client.ts:104-128`, `src/app/api/sourcing/route.ts:119-132`, `supabase/migrations/20261206140726_product_sourcing_p0.sql:15-39`.
- **Rủi ro** — Không tái dựng được phạm vi cho phép khi có tranh chấp. Khó tách mục đích tùy chọn khỏi giao hàng.
- **Căn cứ** — L Điều 9–11, 19. N Điều 6 khoản 1–4.
- **Đề xuất · 3–5 ngày công** — Lập ma trận căn cứ theo từng chủ thể và mục đích. Ghi hồ sơ giám sát khi dùng ngoại lệ. Với hoạt động cần đồng ý, xin trước, không chọn sẵn, tách từng mục đích, lưu chứng cứ có thể xuất và liên kết sự kiện rút lại. Không bắt khách đồng ý theo dõi để được mua hàng.

### VS-04 · P1 · Thực hiện quyền của khách và người nhận

- **Chưa đáp ứng** — Có xem/sửa hồ sơ, xem đơn, yêu cầu tìm hàng và đăng xuất tại máy. Không thấy thủ tục công khai để xin bản dữ liệu, rút đồng ý, phản đối, hạn chế, xóa hoặc phản ánh. Chưa xác minh kênh thủ công.
- **Bằng chứng** — `src/app/(storefront)/account/profile/page.tsx:10-18`, `src/app/api/account/profile/route.ts:8-33`, `src/components/auth/sign-out.tsx:15-20`, `src/app/(storefront)/privacy/page.tsx:3`.
- **Rủi ro** — Bỏ sót yêu cầu của khách vãng lai, người nhận hàng hay người trong ảnh. Đăng xuất không thu hồi các bản sao.
- **Căn cứ** — L Điều 4, 10, 13–15, 37. N Điều 5.
- **Đề xuất · 4–7 ngày công** — Công bố mẫu và kênh tiếp nhận, xác minh tương xứng, cấp mã theo dõi, giao người phụ trách và hạn. Tìm theo nguồn, xử lý ngoại lệ giữ chứng từ, thông báo cho bên xử lý, ghi quyết định và trả lời an toàn. Có thể bắt đầu bằng quy trình thủ công. Xem bảng thời hạn mục 6.

### VS-05 · P1 · Thư tiếp nhận chứa trọn thông tin giao hàng

- **Chưa đáp ứng** — Email tùy chọn và có thể điền sẵn. Khi có email, ứng dụng dựng thư chứa tên, điện thoại, địa chỉ đầy đủ, mặt hàng và tiền. Có kiểm tra định dạng, chưa thấy xác minh người kiểm soát địa chỉ do khách nhập. Thư trạng thái có thể kèm lý do và URL vận đơn.
- **Bằng chứng** — `src/app/(storefront)/checkout/page.tsx:8-13`, `src/lib/server/order-email.ts:24-47`, `src/lib/email/send-email.ts:31-60`, `src/lib/email/templates/order-confirmation.ts:113-146,832-864`, `src/lib/email/templates/order-status.ts:48-116`.
- **Rủi ro** — Nhập nhầm hộp thư có thể làm lộ địa chỉ nhà, số liên hệ và lịch sử mua. Bản sao trong hộp thư khó thu hồi.
- **Căn cứ** — L Điều 3, 15, 17, 19, 37. N Điều 7.
- **Đề xuất · 1–2 ngày công** — Che số và rút gọn địa chỉ trong cả HTML và văn bản, chỉ hiện đầy đủ sau xác thực. Cho khách kiểm tra lại địa chỉ email. Nếu cần gửi chi tiết, xác minh hộp thư trước. Rà lý do tự do và quyền gửi lại.

### VS-06 · P1 · Lưu và xóa trên nhiều bản sao

- **Chưa đáp ứng** — Không thấy lịch lưu tổng thể. Xóa Auth kéo theo hồ sơ và yêu thích nhưng chỉ bỏ liên kết người dùng của đơn, đánh giá và sourcing. Tên, số, địa chỉ, nội dung và ảnh vẫn có thể còn. Bản nháp đã hoàn thành vẫn giữ payload sau khi sao sang yêu cầu. Dọn nháp lọc bản chưa gắn yêu cầu. Cửa sổ rate limit không tự xóa hàng. Dọn email chỉ bao phủ một phần.
- **Bằng chứng** — `supabase/migrations/20261201073407_baseline.sql:133-149,168-192`, `supabase/migrations/20261201073410_secure_checkout.sql:7-24`, `supabase/migrations/20261206140726_product_sourcing_p0.sql:15-40,169-175,282-285`, `scripts/cleanup-sourcing-uploads.mjs:39-75`, `supabase/migrations/20261205110605_admin_order_operations_p1.sql:415-422`.
- **Rủi ro** — Xóa một tài khoản vẫn có thể nhận diện qua các hệ thống khác. Xóa hàng loạt thiếu đánh giá cũng có thể làm mất chứng từ cần lưu.
- **Căn cứ** — L Điều 3, 14, 37. N Điều 5, 7, 12.
- **Đề xuất · 5–9 ngày công** — Chốt thời hạn theo mục đích và nghĩa vụ lưu, tách chứng từ cần giữ, giới hạn truy cập khi hết mục đích chính. Bỏ bản sao payload sau hoàn tất khi đủ điều kiện, đặt lịch dọn, theo dõi lỗi và kiểm tra xóa trên Storage, thư, log, chat, bản xuất, bản sao phục hồi. Thử bằng dữ liệu giả.

### VS-07 · P1 · Phạm vi dữ liệu khi xuất và in

- **Chưa đáp ứng** — Có giới hạn xuất, quyền riêng, log người xuất/phạm vi/số đơn. Quyền `orders.export.pii` chỉ điều khiển email và địa chỉ. Tên, số điện thoại vẫn trong Excel khi có quyền xuất thông thường. RPC phiếu lấy hàng cũng trả tên, điện thoại, địa chỉ, ghi chú, dù nhánh in lấy hàng chỉ cần mã đơn và hàng hóa.
- **Bằng chứng** — `src/app/api/admin/orders/export/route.ts:29-60,66-74`, `supabase/migrations/20261205110605_admin_order_operations_p1.sql:79-90,314-323,328-331,358-362`, `src/lib/admin/orders/export.ts:96-100`, `src/components/admin/orders/order-documents.tsx:19-79,96-100`.
- **Rủi ro** — Xuất theo bộ lọc có thể lên tới 5.000 đơn. Dữ liệu dư có thể đi vào file hoặc kết quả RPC. Chưa thấy bằng chứng công khai, hoặc có vai trò thực tế chỉ được cấp một trong hai quyền.
- **Căn cứ** — L Điều 3, 17, 30, 37. N Điều 12.
- **Đề xuất · 2–4 ngày công** — Xác nhận ma trận công việc, mặc định cắt hoặc che trường định danh tại SQL, tách dữ liệu theo loại phiếu. Kiểm tra lại quyền xuất/nhận bản in, cảnh báo xuất hàng loạt và quy định hủy bản sao. Ghi mục đích và nhóm cột xuất thay vì nội dung thô.

### VS-08 · P1 · Lịch sử xem và thiết bị dùng chung

- **Chưa đáp ứng** — Trang sản phẩm tự ghi danh sách gần đây theo trình duyệt, giới hạn 8 ID nhưng chưa thấy hạn theo thời gian, tùy chọn tắt hay xóa riêng. Đăng xuất giữ giỏ. Cookie khách riêng tồn tại tối đa 30 ngày và có thể cấp quyền tra cứu đơn khách cùng mã đơn.
- **Bằng chứng** — `src/app/(storefront)/products/[category]/[slug]/page.tsx:124-128`, `src/components/product-detail/recently-viewed-products.tsx:21-56`, `src/components/auth/sign-out.tsx:16-20`, `src/lib/server/security.ts:100-139`, `supabase/migrations/20261201073410_secure_checkout.sql:124-129`.
- **Rủi ro** — Người dùng kế tiếp có thể thấy sở thích hoặc tiếp tục phiên khách khi có mã đơn. Chưa đủ căn cứ coi mọi danh sách ID cục bộ là dữ liệu cá nhân. Nếu theo dõi hành vi của cá nhân nhận diện được, cần xử lý như NC.
- **Căn cứ** — L Điều 2–4, 9–11, 19. N Điều 4 khoản 1 điểm l, khoản 2 và Điều 6.
- **Đề xuất · 2–3 ngày công** — Đánh giá khả năng gắn định danh, giới hạn thời gian, cung cấp tắt/xóa lịch sử, kết thúc phiên khách trên máy chung với cảnh báo giữ cách tra đơn. Tách cookie cần thiết và tính năng tùy chọn. Xin đồng ý phù hợp khi cần trước lúc ghi.

### VS-09 · P1 · Hồ sơ đánh giá tác động và nhà cung cấp

- **Chưa đủ thông tin để kết luận** — Có điểm tiếp nhận qua Auth, cloud, email, tạo QR và liên kết Zalo. Chưa biết nơi xử lý, các bên ký, ngày vận hành, hồ sơ đã nộp hay ngoại lệ. URL VietQR chứa tham chiếu ngẫu nhiên có thể đối chiếu với đơn tại cửa hàng.
- **Bằng chứng** — `docs/database-environments.md:8-11`, `src/lib/supabase/server.ts:33-56`, `src/lib/email/send-email.ts:42-60`, `src/lib/payments/vietqr.ts:38-48`, `src/app/api/orders/payment/qr/route.ts:31-61`, `supabase/migrations/20261206070852_manual_vietqr_bank_transfer.sql:54-55`.
- **Rủi ro** — Có thể bỏ sót bên tiếp nhận, log URL, nhà thầu phụ hoặc hạn nộp. Region chính chưa giải quyết hết các trường hợp chuyển.
- **Căn cứ** — L Điều 17, 20–22, 30, 37–39. N Điều 7, 12, 17–20, 41. S Điều 42–45, 48–49.
- **Đề xuất · 4–8 ngày công** — Kiểm tra ngay mốc 60 ngày, ngoại lệ và biên nhận theo mục 3. Hoàn thành sơ đồ, hợp đồng, hồ sơ và đánh giá biện pháp giảm rủi ro. Xác nhận VietQR có lưu URL hay không, cân nhắc tạo QR nội bộ nếu không cần truyền tham chiếu. Nâng ưu tiên pháp lý ngay khi xác định sắp đến hoặc quá hạn.

### VS-10 · P1 · Bằng chứng vận hành cloud, RLS và tài khoản đặc quyền

- **Cần kiểm tra thủ công** — Migration thiết kế bucket sourcing riêng, nhưng câu tạo bỏ qua xung đột nếu bucket đã tồn tại. Có hàng rào quyền, giới hạn môi trường và kiểm thử trong repo. Không thể suy ra trạng thái bucket, RLS, quyền cấp thêm, mã hóa, MFA hay phân tách môi trường thật từ đó.
- **Bằng chứng** — `supabase/migrations/20261206140726_product_sourcing_p0.sql:78-95`, `supabase/tests/security.test.sql:6-15,23-34`, `src/lib/supabase/server.ts:33-76`, `src/lib/auth/authorization.ts:16-47`, `src/lib/server/security.ts:163-185`.
- **Rủi ro** — Sai khác cấu hình có thể ảnh hưởng nhiều dữ liệu riêng tư, nhất là ảnh và tác vụ dùng quyền cao. Chưa có chứng cứ bucket công khai sai hoặc lộ khóa.
- **Căn cứ** — L Điều 30, 37. N Điều 4 khoản 2, Điều 12 khoản 1–4 về bảo mật, mã hóa khi lưu/truyền và phân quyền.
- **Đề xuất · 2–4 ngày công** — Đối chiếu bảng kiểm mục 6 trên cấu hình đã che thông tin. Rà quyền nhân viên, MFA, thu hồi quyền, luân chuyển khóa, quyền CI và quy tắc header IP tin cậy. Nếu phát hiện ảnh riêng công khai, chuyển xử lý sự cố ngay.

### VS-11 · P1 · Log, URL và hiện vật kiểm thử

- **Chưa đáp ứng** — Công cụ quản trị in kết quả có ID, email và vai trò ra đầu ra chuẩn. Một số xử lý lỗi ghi nguyên đối tượng. Từ khóa, mã đơn, tham số OAuth đi qua URL. Script kiểm tra có chức năng chụp màn hình. Git theo dõi 273 tệp trong `artifacts` gồm 166 PNG, 92 JSON, 13 log và 2 TXT. Chưa kiểm tra nội dung và không khẳng định có dữ liệu thật.
- **Bằng chứng** — `scripts/admin-access.mjs:13-22`, `src/app/api/admin/articles/route.ts:156-162,236-239`, `src/app/api/blog/route.ts:14`, `src/components/sourcing/search.tsx:22-23,55-56`, `src/components/shopping/checkout-page.tsx:370-378`, `src/app/auth/callback/route.ts:9-23`, `scripts/validate-admin-orders.mjs:854-886`.
- **Rủi ro** — Lịch sử terminal, CI, hệ thống giám sát, log truy cập và kho Git có thể lưu thông tin ngoài thời hạn nghiệp vụ. Header no-store không điều khiển access log.
- **Căn cứ** — L Điều 3, 14, 30, 37. N Điều 12.
- **Đề xuất · 2–4 ngày công** — Chỉ ghi trường đã duyệt, che email/ID, loại query và dữ liệu xác thực khỏi log. Giới hạn quyền và hạn giữ hiện vật, rà nguồn fixture và quy trình chụp bằng dữ liệu giả. Nếu xác nhận có sự cố, lưu bằng chứng tối thiểu và đánh giá nghĩa vụ thông báo trước khi xử lý bản sao.

### VS-12 · P1 · Nhân sự, tiếp nhận sự cố và dữ liệu nhạy cảm

- **Cần kiểm tra thủ công** — Có log thao tác và quyền ứng dụng. Chưa xác minh phân công nhân sự bảo vệ dữ liệu, quy chế NC, quy trình đánh giá sự cố và đầu mối nhà cung cấp. Đây là nghĩa vụ tổ chức, bằng chứng mã dưới đây chỉ xác định hệ thống liên quan.
- **Bằng chứng** — `supabase/migrations/20261202110448_admin_portal_foundation.sql:84-100`, `supabase/migrations/20261205064231_admin_order_management.sql:27-53`, `src/components/shopping/bank-transfer-payment.tsx:315-331`.
- **Rủi ro** — Chậm xác định chủ thể ảnh hưởng, chậm thông báo hoặc áp dụng nhầm ngoại lệ quy mô khi trực tiếp xử lý NC.
- **Căn cứ** — L Điều 23, 25, 33, 37–38. N Điều 4 khoản 2, Điều 13–14, 28, 41.
- **Đề xuất · 2–4 ngày công** — Xác minh điều kiện áp dụng, giao đầu mối, quy định phân quyền, quy trình tiếp nhận, lưu biên bản, phân loại và diễn tập tình huống gửi sai email, chia sẻ nhầm ảnh hoặc thất lạc file xuất. Thống nhất thời gian báo của nhà cung cấp.

### VS-13 · P2 · Yêu cầu hoàn thiện hồ sơ sớm

- **Chưa đủ thông tin để kết luận** — Sau OAuth, người chưa đủ hồ sơ được chuyển đến bước nhập tên, số và địa chỉ. Cả ba cần cho trạng thái hoàn tất. Trang danh sách đơn vẫn có thể yêu cầu đăng nhập mà không bắt buộc hoàn tất. Không thấy căn cứ mọi mục đích đăng nhập đều cần địa chỉ.
- **Bằng chứng** — `src/lib/auth/navigation.ts:26-28`, `src/app/(auth)/auth/complete-profile/page.tsx:14-26`, `src/lib/auth/profile.ts:18-36`, `src/lib/account/orders.ts:14`.
- **Rủi ro** — Tạo cảm giác bắt buộc lưu địa chỉ lâu dài trước khi có nhu cầu giao hàng.
- **Căn cứ** — L Điều 3, 9 khoản 4, Điều 11, 19.
- **Đề xuất · 1–2 ngày công** — Cho phép hoàn thiện sau nếu mục đích chưa cần giao hàng, tách nhập cho đơn hiện tại và lưu dùng lại, giải thích dữ liệu cần thiết từng bước.

### VS-14 · P2 · Dữ liệu tự do, ảnh và nội dung công khai

- **Chưa đáp ứng** — Có kiểm tra định dạng ảnh nhưng còn lưu tên tệp gốc và link tham khảo. Bình luận đã duyệt công khai phần nội dung. Admin có thể tải trực tiếp lên bucket công khai, kể cả bìa trước khi bài được công bố. Việc có bucket staging riêng không bảo đảm mọi ảnh đi qua đó.
- **Bằng chứng** — `src/app/api/sourcing/uploads/route.ts:63-82`, `src/lib/sourcing/model.ts:119-136,189-200`, `src/lib/catalog/queries.ts:257-262`, `supabase/migrations/20261201073407_baseline.sql:286-289`, `supabase/migrations/20261202110448_admin_portal_foundation.sql:5-13`, `supabase/migrations/20261215100000_admin_articles.sql:32-37`, `src/app/api/admin/articles/route.ts:156-201`, `src/app/api/admin/media/route.ts:61-94`.
- **Rủi ro** — Tên tệp, hình chụp, nội dung đánh giá, PDF hoặc link có thể chứa thông tin riêng tư của người gửi, trẻ em hoặc bên khác. Chưa có bằng chứng cửa hàng thực tế xử lý dữ liệu trẻ em.
- **Căn cứ** — L Điều 3, 11, 16, 24. N Điều 3–4, 6.
- **Đề xuất · 2–3 ngày công** — Bỏ tên gốc nếu không cần, cảnh báo trước upload, làm sạch link và metadata, kiểm duyệt trước công khai, có kênh gỡ. Nếu phát sinh dữ liệu trẻ em, xác minh người đại diện và điều kiện riêng tại L Điều 24, nhất là công bố đời tư trẻ từ đủ 7 tuổi.

### VS-15 · P2 · Cookie Auth và vòng đời bằng chứng tra đơn khách

- **Cần kiểm tra thủ công** — Cookie khách có thời hạn và HttpOnly. Cookie Auth dùng tùy chọn của thư viện SSR. Mã thư viện cài cục bộ có mặc định SameSite=Lax, HttpOnly tắt và maxAge 400 ngày. Đây là thuộc tính cookie mặc định, không phải thời hạn hiệu lực được xác nhận của phiên Auth. Hàm kiểm tra bằng chứng riêng tra đơn khách so khớp băm, chưa thấy giới hạn tuổi riêng trong điều kiện này.
- **Bằng chứng** — `src/lib/supabase/client.ts:5-8`, `src/lib/supabase/server.ts:16-30`, `node_modules/@supabase/ssr/src/utils/constants.ts:4-9`, `src/proxy.ts:8-22`, `src/lib/server/security.ts:100-145`, `supabase/migrations/20261201073410_secure_checkout.sql:124-129`.
- **Rủi ro** — Chia sẻ thiết bị, lộ bằng chứng tra cứu hoặc mã chạy trong trình duyệt có thể kéo dài khả năng xem dữ liệu ngoài nhu cầu.
- **Căn cứ** — L Điều 3, 30, 37. N Điều 12.
- **Đề xuất · 1–3 ngày công** — Xác minh thuộc tính cookie thực tế, thời hạn phiên, đăng xuất và thu hồi đa thiết bị. Quy định thời hạn, thu hồi và cấp lại bằng chứng tra đơn tương xứng nhu cầu hỗ trợ. Rà chính sách bảo mật nội dung và tính tương thích với client Auth trước khi thay đổi cookie.

## 6. Bảng kiểm dành cho vận hành và pháp chế

### Thời hạn thực hiện quyền

Theo [N Điều 5 khoản 2–5, Công báo tr. 5–7](https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/cong-bao-so-18-ngay-18-01-46924signed-1768637757042330005940.pdf#page=5), phản hồi yêu cầu đúng thủ tục trong **02 ngày làm việc**. Bảng dưới ghi thời hạn thực hiện bằng **ngày**, không cộng thêm hai ngày phản hồi. Chỉ gia hạn một lần khi cần, phải thông báo lý do và chứng minh tính hợp lý.

| Nhóm yêu cầu | Thông thường | Trường hợp có bên xử lý/bên thứ ba theo đúng khoản tương ứng | Gia hạn tối đa |
|---|---:|---|---:|
| Rút lại, hạn chế, phản đối | 15 | 20 khi cần bên khác ngừng xử lý. Xét ngoại lệ L Điều 19. | 15 |
| Xem, chỉnh sửa, cung cấp | 10 | 15 khi cần bên khác chỉnh sửa | 10 |
| Xóa | 20 | 30 khi cần bên khác cung cấp, xóa hoặc hạn chế | 20 |
| Yêu cầu biện pháp bảo vệ | 15 | Không nêu mốc riêng tại khoản 5 | 15 |

### Các bằng chứng cần kiểm tra thủ công

| Chủ trì | Bằng chứng cần có để khép lại đánh giá |
|---|---|
| Người quản lý Supabase | Danh mục dự án và môi trường đã che mã định danh. So khớp migration, RLS, quyền bảng/cột và EXECUTE, schema lộ qua API, vai trò chạy hàm đặc quyền, policy Storage và thuộc tính public. Xác nhận `sourcing-request-images`, `admin-product-staging` riêng tư và `product-images`, `datasheets`, `article-covers` chỉ chứa nội dung được công khai. Kiểm tra mã hóa, lịch backup, vòng đời xóa sau phục hồi, quyền support và cấu hình phiên Auth. |
| Chủ hạ tầng và Google OAuth | Region theo từng dịch vụ, pháp nhân, vị trí CDN/log, mã hóa trên đường truyền và khi lưu, tài khoản vận hành, MFA, phân quyền môi trường và preview. Kiểm tra redirect, scope, cookie, Origin, IP được proxy ghi đè, cache phản hồi có danh tính và log đã che tham số. Chỉ cần bản mô tả hoặc ảnh cấu hình đã che toàn bộ giá trị nhạy cảm. |
| Nhóm vận hành đơn | Ma trận phân quyền admin, voucher, in, xuất, xác nhận tiền, ghi chú, ảnh và gửi lại thư. Lịch chạy và số liệu tổng hợp dọn ảnh, thư, hàng đợi lỗi, tệp xuất. Xác minh tài khoản nhận tiền, vòng đời chứng từ, clipboard, Zalo, hợp đồng giao nhận và quyền trên thiết bị. |
| Quản lý nhà cung cấp | Xác minh Resend, VietQR, Zalo, dịch vụ hỗ trợ và kho mã. Kiểm tra nhà thầu phụ, thay đổi điểm xử lý, phạm vi log, theo dõi email, truy cập từ xa, yêu cầu xóa và thông báo sự cố. Kết quả đánh giá hằng năm tại N Điều 12 khoản 3 điểm d là nội dung cần đối chiếu với nhà cung cấp cloud. |
| Pháp chế và đầu mối bảo vệ dữ liệu | Hồ sơ phân loại, căn cứ, yêu cầu của chủ thể, hợp đồng, nhân sự, hồ sơ đánh giá tác động và biên nhận. Đối chiếu cả dữ liệu nhân viên, người đặt hộ và người chưa thành niên nếu phát sinh. |

**Quy mô và chuyển tiếp.** Theo L Điều 38 khoản 2–3 và N Điều 41, doanh nghiệp nhỏ hoặc khởi nghiệp có thể được lựa chọn thực hiện trong giai đoạn 5 năm từ ngày Luật có hiệu lực, hộ kinh doanh hoặc doanh nghiệp siêu nhỏ có thể được miễn các nội dung tại L Điều 21, 22 và khoản 2 Điều 33. Phải loại trừ trường hợp kinh doanh dịch vụ xử lý dữ liệu cá nhân, trực tiếp xử lý NC hoặc đạt từ 100.000 chủ thể tính tích lũy. Không dùng số tài khoản làm số chủ thể nếu còn khách vãng lai. Không áp dụng cơ chế này để tự miễn L Điều 20. Cần chốt đặc biệt việc nhận lịch sử giao dịch và theo dõi hành vi trước khi dựa vào ngoại lệ.

**Sự cố.** Theo L Điều 23 và N Điều 28, lập biên bản, xác định bên chịu trách nhiệm và mức ảnh hưởng. Khi thỏa điều kiện khoản 1 Điều 23 về nguy cơ tổn hại hoặc xâm phạm lợi ích được liệt kê, bên có nghĩa vụ thông báo cơ quan chuyên trách chậm nhất **72 giờ kể từ khi phát hiện**. Bên xử lý báo kịp thời cho bên kiểm soát hoặc bên kiểm soát và xử lý. Chuẩn bị Mẫu 08, thông tin sự việc, loại và lượng dữ liệu, đầu mối, hậu quả và biện pháp. Báo cáo này không xác nhận sự cố đã xảy ra.

## 7. Tóm tắt điều hành

- Rà soát tĩnh ghi nhận 15 phát hiện, gồm 1 P0, 11 P1 và 3 P2. Mức ưu tiên không đồng nghĩa mức vi phạm.
- Điểm cần can thiệp sớm nhất là hướng dẫn gửi ảnh giao dịch qua Zalo. Có thể giảm dữ liệu bằng đối soát mã và số tiền.
- Mã có RLS, kiểm tra quyền theo tác nhân, bảo vệ phiên khách và ảnh sourcing riêng tư theo thiết kế.
- Chính sách, liên kết chân trang, thông báo checkout và quy trình thực hiện quyền còn thiếu hoặc chưa nhất quán.
- Lịch sử xem cục bộ và ảnh giao dịch cần được phân loại kỹ trước khi áp dụng ngoại lệ cho doanh nghiệp nhỏ.
- Email, Excel, dữ liệu phiếu lấy hàng và bản sao yêu cầu tìm linh kiện là các điểm có thể giảm dữ liệu ngay.
- Cần xác nhận nơi xử lý, nhà thầu phụ và ngày đầu xử lý/chuyển. Chưa xác định region hoặc tình trạng nộp hồ sơ.
- Chưa đủ bằng chứng kết luận có vi phạm pháp luật, lộ dữ liệu hoặc chuyển dữ liệu trái phép.

### P0 cần xử lý ngay

1. **VS-01** — Chủ cửa hàng và người phụ trách thanh toán xác nhận luồng thực tế, ưu tiên đối soát không cần ảnh, ngừng đề nghị ảnh nguyên vẹn. Chỉ khép lại khi có hướng dẫn giảm dữ liệu, người được nhận, điều kiện lưu/xóa và cách xử lý ngoại lệ trên mọi thiết bị liên quan.

### Công việc pháp lý ngoài mã nguồn

1. Xác định pháp nhân, vai trò, hoạt động xử lý, phân loại NC, nhóm chủ thể và căn cứ cho từng mục đích. Phê duyệt quy chế phân quyền, xử lý dữ liệu nhân viên, người nhận khác người mua và dữ liệu trẻ em nếu có.
2. Kiểm tra ngay ngày bắt đầu, ngoại lệ, hồ sơ đánh giá tác động xử lý và chuyển xuyên biên giới, lịch cập nhật và giấy tiếp nhận. Lưu văn bản giải trình nếu thuộc diện ngoại lệ.
3. Bổ sung thỏa thuận chuyển giao khi thuộc L Điều 17 khoản 1 điểm a, c, d và N Điều 7. Rà riêng yêu cầu bảo vệ NC khi chuyển giao theo N Điều 7 khoản 2. Soát hợp đồng cloud theo N Điều 12 về luật áp dụng, đầu mối, bảo mật, nhà thầu phụ, thay đổi, quyền và xóa.
4. Phê duyệt thông báo, mẫu đồng ý, quy trình rút lại và thực hiện quyền, lịch lưu/hủy từng nhóm kể cả chứng từ theo luật chuyên ngành. Chỉ định nhân sự hoặc dịch vụ đủ điều kiện nếu thuộc diện, tập huấn và diễn tập sự cố.

### Thông tin cần chủ dự án cung cấp

- Loại hình và quy mô đơn vị, dịch vụ kinh doanh, số chủ thể tích lũy ước tính, ngày ra mắt, ngày đầu xử lý và ngày chuyển lần đầu theo từng bên.
- Danh sách môi trường và chức năng bật thực tế. Có nhận preorder qua chat, dùng phân tích ngoài mã, nhận ảnh, xử lý dữ liệu trẻ em hoặc chuyển yêu cầu cho nhà cung ứng không.
- Sơ đồ hạ tầng, quốc gia xử lý/lưu/backup/hỗ trợ, pháp nhân và nhà thầu phụ, cấu hình đã che dữ liệu theo bảng kiểm, lịch vận hành và quyền theo vai trò.
- Hợp đồng và điều khoản dữ liệu, biên nhận hồ sơ, quy trình quyền, báo sự cố, chính sách lưu, đầu mối theo chức danh, kênh liên hệ, quy tắc xuất/in và quản lý Zalo.

Chỉ cần tài liệu đã lược bỏ định danh, số liệu tổng hợp và biểu mẫu trắng. Không cung cấp mật khẩu, khóa, dữ liệu phiên, thông tin khách hàng, ảnh giao dịch hay bản ghi thật.

### Tổng effort dự kiến

| Nhóm | Phạm vi | Ngày công |
|---|---|---:|
| P0 | VS-01 | 1–2 |
| P1 | VS-02 đến VS-12 | 29–53 |
| P2 | VS-13 đến VS-15 | 4–8 |
| **Tổng** | **15 phát hiện** | **34–63** |

Ước tính cộng gộp cho kỹ thuật, kiểm thử, vận hành và pháp chế nội bộ, giả định 8 giờ/ngày công, một cửa hàng và hệ thống hiện tại. Không tính thời gian chờ cơ quan, nhà cung cấp hoặc thay đổi nền tảng lớn. Công việc pháp lý và bảng kiểm đã tính trong các phát hiện tương ứng. Có thể giảm sau khi nhận bằng chứng kiểm soát sẵn có.
