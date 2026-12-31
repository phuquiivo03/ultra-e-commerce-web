# Eshop — Báo cáo rà soát và kế hoạch refactor

Đánh giá ngày **30/12/2026**, tại commit `86983d5`, theo Ponytail Full. Trạng thái **chưa triển khai**. Các số liệu và dự toán dưới đây thuộc thời điểm đánh giá.

## 1. Kết luận và cách dùng lại

Nên refactor từng phần, giữ nguyên giao diện, URL, nghiệp vụ, quyền truy cập và dữ liệu. Ưu tiên bỏ công việc thừa trên trang chủ, dọn code đã tắt và CSS trùng. Giữ kiến trúc Next.js App Router và Supabase hiện tại.

Khi bắt đầu lại, so sánh nhánh hiện tại với commit đánh giá, đọc hướng dẫn trong `AGENTS.md` và tài liệu Next.js cài trong dự án. Chạy lại các kiểm tra ở giai đoạn 0. Với mỗi mục, xác nhận vấn đề còn tồn tại trước khi sửa. Đánh dấu hoàn thành sau khi kiểm thử và ghi lại commit, kết quả cùng credits đã dùng.

**Ngân sách đề xuất** khoảng 300–610 credits cho 8 giai đoạn, dự phòng đến 700. Bắt đầu với 70–140 credits cho đợt đầu rồi tính lại theo mức sử dụng thực tế.

## 2. Hiện trạng

| Hạng mục | Kết quả |
|---|---:|
| Dòng trong src | 51.102 |
| File TS / TSX | 128 / 216 |
| CSS | 20 file, 13.698 dòng (26,8%) |
| Pages / API routes | 56 / 38 |
| Database migrations | 38 |
| Dependencies production / development | 21 / 16 |
| File trong artifacts được Git theo dõi | 277 |
| Dung lượng thư mục artifacts | 43 MB |
| Test Node đạt / tổng | 142 / 142 |
| Chẩn đoán TypeScript về code không dùng | 23 |

Đã phân tích tĩnh, kiểm tra một số đoạn trùng và nơi gọi liên quan, chạy hai lệnh sau.

```sh
node --test tests/*.test.mjs
node_modules/.bin/tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters
```

Bộ test Node đạt, không có test bị bỏ qua. Lệnh TypeScript với hai cờ kiểm tra bổ sung trả về 23 chẩn đoán. Chưa chạy production build, toàn bộ browser test, database integration, CSS coverage hoặc đo tải. Chưa đọc từng dòng nghiệp vụ. Giả định cửa hàng nhỏ đến vừa có khách và nhân viên quản trị truy cập đồng thời.

## 3. Phát hiện theo thứ tự ưu tiên

### P1 — Dữ liệu và code không còn dùng

1. **Trang chủ vẫn lấy sản phẩm cảm biến dù đã ẩn mục này.** [HomePage](../src/components/home/home-page.tsx#L27) nhận `sensorProducts`. [storefrontHome](../src/lib/catalog/source.ts#L34) vẫn lấy dữ liệu khi lọc, tìm kiếm hoặc dùng fixture. [loadHomeShelves](../src/lib/catalog/queries.ts#L125) còn tìm ID cảm biến và gộp chúng vào danh sách sản phẩm cần tải. Bỏ phần việc thừa ở cả hai nhánh, giữ thứ tự, cache và bộ lọc. Cập nhật [test cache](../tests/catalog-cache.test.mjs#L131) để kiểm tra không còn truy vấn dư và vẫn làm mới dữ liệu đúng. Đo số truy vấn trước và sau.
2. **JSX bị vô hiệu hóa vẫn còn trong source.** [Trang chủ](../src/components/home/home-page.tsx#L36) có ServiceStrip (60 dòng), LabFeature (23), BrandStrip (31), TechnicalGuides (82) và section cảm biến đã comment. Bốn component tổng cộng 196 dòng. Kiểm tra cả [CatalogShoppingActions](../src/components/catalog/catalog-client.tsx#L234), ProductReviews và [phần đánh giá sản phẩm](../src/components/product-detail/product-detail-experience.tsx#L217). Xác nhận không còn nơi dùng, kể cả import động, trước khi xóa component, CSS và asset riêng. Giữ API và dữ liệu đánh giá nếu còn được dùng.
3. **23 chẩn đoán unused.** HomePage có 9, HeroSection 3, HeroCarousel 2, ProductDetailExperience 2, các file khác 7. Rà lại LibraryBig, ProductReviews, CatalogShoppingActions, ShoppingBag, toggleFavorite, favorite và setPaused. [Carousel](../src/components/home/hero-carousel.tsx#L14) đọc paused nhưng không dùng setter. Kiểm tra khả năng tạm dừng, bàn phím và reduced motion trước khi bỏ state. Sau khi dọn, thêm kiểm tra vào CI.

### P2 — CSS, component và dữ liệu mẫu

4. **CSS có khai báo lặp.** So sánh [shopping-enhancements.css](../src/app/shopping-enhancements.css#L385) và [catalog.css](../src/app/(storefront)/products/catalog.css#L625). Các rule backdrop, heading, h2 và icon-button của catalog-dialog trùng nhau. Border radius gần đó khác nhau (6px và 8px). Giữ khác biệt có chủ đích và kiểm tra thứ tự ghi đè khi chuyển trang. Đo coverage ở nhiều kích thước và trạng thái trước khi bỏ selector. Giữ reset, màu, typography và spacing dùng chung trong CSS toàn cục.

| CSS cần rà | Dòng |
|---|---:|
| globals.css | 2.728 |
| shopping-enhancements.css | 2.233 |
| sourcing.css | 1.501 |
| product-detail.css | 1.259 |
| catalog.css | 1.182 |
| orders.css | 1.017 |
| Admin orders.css | 799 |
| Admin sourcing.css | 764 |
| blog.module.css | 563 |

5. **Component lớn cần kiểm tra trách nhiệm.** Chỉ tách khi có lợi cho việc đọc, kiểm thử hoặc dùng lại. Ví dụ checkout có thể tách địa chỉ, thanh toán, tóm tắt và voucher. Page điều phối luồng, server xác thực giá, tồn kho, voucher và quyền đặt hàng.

| File | Dòng | Ưu tiên |
|---|---:|---|
| order-pages.tsx | 970 | Cao |
| checkout-page.tsx | 811 | Rất cao |
| product-detail-experience.tsx | 741 | Cao |
| order-list.tsx | 686 | Cao |
| order-actions.tsx | 646 | Rất cao |
| storefront-interactions.tsx | 636 | Rất cao |
| fixture-order-pages.tsx | 608 | Cao |
| voucher-manager.tsx | 598 | Cao |
| request-form.tsx | 587 | Trung bình |
| request-detail.tsx | 535 | Trung bình |

6. **Fixture vẫn có người dùng.** mock-products.ts (672 dòng), fixtures.ts (550) và fixture-order-pages.tsx (608) có tổng 1.830 dòng. Test, script seed và kiểm tra catalog còn dùng dữ liệu mẫu. Kiểm tra thêm fixtureMode(), mock-shopping-service.ts và import động. Cô lập code chỉ phục vụ test trong tests/fixtures nếu phù hợp. Giữ chế độ demo hoặc offline đang hoạt động cho đến khi có quyết định bỏ tính năng.
7. **Artifacts cần phân loại.** Trong 277 file có 83 database, 53 shopping, 35 sourcing, 25 product detail, 21 catalog, 15 UI refactor, 15 category menu và 30 file khác. Giữ ảnh chuẩn, bằng chứng kiểm toán và tài liệu triển khai còn giá trị. Chỉ loại output tạm có thể tạo lại, cập nhật .gitignore và giữ nguyên lịch sử Git.

### P3 — Kiến trúc và công cụ

8. **Thống nhất nơi đặt code theo nghiệp vụ.** Giữ route ở src/app, UI ở src/components, logic nghiệp vụ ở src/lib. Rà ranh giới giữa src/lib/catalog.ts, src/lib/catalog/, src/data/catalog/, src/components/catalog/ và các trang products. Điều chỉnh theo từng module khi có thay đổi liên quan, tránh di chuyển hàng loạt.
9. **Rà 38 API routes.** So sánh cách đọc request, validation, xác thực, phân quyền, lỗi, response, cache và Supabase client. Chỉ gom khi hành vi giống nhau. [Checkout](../src/app/api/checkout/route.ts) phải giữ idempotency, guest session, kiểm tra thanh toán, RPC create_order, phân quyền production, làm mới tồn kho và gửi email sau khi tạo đơn.
10. **Scripts và cấu hình.** Trong [package.json](../package.json), db:types và db:types:cloud gọi cùng script, db:setup-local gọi trạng thái migration. Kiểm tra README, CI và workflow của developer trước khi gộp. Rà đường dẫn build cũ trong [tsconfig](../tsconfig.json), nhất là .next-machmo-v2-admin-performance. Có thể dùng Knip để lập danh sách nghi vấn, sau đó kiểm tra import động và phụ thuộc gián tiếp. Chưa xác nhận package nào có thể xóa.

## 4. Giới hạn an toàn và mức tinh giản dự kiến

Giữ file database.types.ts được sinh tự động, lịch sử migration, RLS, RBAC, validation checkout, chống tạo đơn trùng, xác minh thanh toán, email retry và worker, fixture cần cho test, accessibility và cache invalidation. Mọi thay đổi database cần có lý do nghiệp vụ riêng và thử trên môi trường cô lập.

| Nhóm | Dòng có thể giảm |
|---|---:|
| Import, biến và JSX đã comment | 100–300 |
| Component hết nơi dùng | 200–600 |
| CSS dư và trùng | 800–2.500 |
| Logic trùng | 300–900 |
| Đơn giản hóa component | 200–600 |
| Cấu hình và tiện ích dư | 50–200 |
| **Tổng dự toán** | **1.650–5.100** |

Ước tính còn khoảng 46.000–49.500 dòng source và 11.200–12.900 dòng CSS. Đây là giả định lập ngân sách, chưa đo toàn bộ code chết. Ưu tiên giữ hành vi của 56 trang và 38 API, đưa unused về 0 và giữ độ bao phủ của 142 test hiện tại. Không dùng số dòng xóa làm tiêu chí nghiệm thu.

## 5. Kế hoạch triển khai

### Đợt 1 — Dọn source, 70–140 credits

- [ ] **Giai đoạn 0 · Thiết lập mốc so sánh · 15–30 credits · Rủi ro thấp.** Kiểm kê route và luồng người dùng. Chạy lint, typecheck, build, unit tests. Chuẩn bị database test riêng. Chụp ảnh desktop, tablet, mobile. Đo bundle, request và truy vấn chính. Ghi lại hành vi checkout, orders và admin.
- [ ] **Giai đoạn 1 · Code dư · 20–40 credits · Thấp.** Dọn import, biến, JSX comment và component hết nơi dùng. Kiểm tra export, dependency, config và artifacts. Bỏ truy vấn cảm biến dư kèm test cache. Kiểm tra lại 23 chẩn đoán.
- [ ] **Giai đoạn 2 · CSS · 35–70 credits · Trung bình.** Đo coverage theo trang, dọn selector thừa, gộp rule trùng, chuẩn hóa biến và thu hẹp phạm vi global. So sánh ảnh responsive và trạng thái tương tác.

### Đợt 2 — Refactor ứng dụng, 145–290 credits

- [ ] **Giai đoạn 3 · Storefront · 40–80 credits · Trung bình.** Rà homepage, carousel, navigation, tìm kiếm, catalog, chi tiết, so sánh, yêu thích, blog và projects. Kiểm tra request và dữ liệu thừa.
- [ ] **Giai đoạn 4 · Shopping và checkout · 60–120 credits · Rất cao.** Rà cart, giá, voucher, guest checkout, thanh toán, VietQR, xác nhận và tra cứu đơn, đơn trong tài khoản. Tách fixture theo phạm vi sử dụng. Đối chiếu tổng tiền, tồn kho, trạng thái và quyền truy cập.
- [ ] **Giai đoạn 5 · Admin · 45–90 credits · Cao.** Rà product editor, bảng sản phẩm, danh sách và thao tác đơn, voucher, bài viết, media, sourcing, React Query, cache keys và xuất dữ liệu.

### Đợt 3 — Củng cố hệ thống, 85–180 credits

- [ ] **Giai đoạn 6 · Backend và Supabase · 50–110 credits · Cao.** Rà API, validation, lỗi, ranh giới client/server, truy vấn, cache, email jobs, runtime dependencies, migrations và indexes. Đo lại hiệu năng.
- [ ] **Giai đoạn 7 · Kiểm thử hồi quy · 35–70 credits · Thấp.** Chạy unit, browser, database integration, RBAC, visual regression và production build. So sánh hiệu năng, cập nhật README, thêm kiểm tra pull request vào CI và ghi báo cáo trước/sau.

## 6. Nghiệm thu từng thay đổi

Mỗi lần sửa một phạm vi nhỏ. Chạy test trước khi sửa, sau đó lint, typecheck, unit test, integration và browser test liên quan. So sánh hành vi và giao diện, đọc lại diff, xử lý regression rồi mới commit riêng. Kiểm tra đích kết nối của script DB, email, thanh toán trước khi chạy.

| Luồng | Hành vi phải giữ |
|---|---|
| Homepage | Banner, danh mục, sản phẩm, thứ tự và cache |
| Catalog | Tìm kiếm, lọc, sắp xếp và phân trang |
| Chi tiết sản phẩm | Hình ảnh, giá, thông số và tồn kho |
| Cart và favorites | Thêm, sửa, xóa, đồng bộ, lưu và bỏ yêu thích |
| Checkout và voucher | Địa chỉ, phí vận chuyển, điều kiện, giảm giá, tổng tiền và gửi lại yêu cầu |
| Thanh toán | VietQR và thông báo thanh toán |
| Đơn hàng | Tạo, tra cứu, hủy và quyền xem đơn |
| Auth và admin | Đăng nhập, đăng xuất, session, phân quyền và CRUD |
| Sourcing | Upload, gửi và xử lý yêu cầu |
| Email | Nội dung, gửi và thử lại khi lỗi |
| SEO | Metadata, URL và sitemap |

Tránh rewrite toàn bộ, đổi framework, thay UI, chuyển toàn bộ sang Tailwind, thêm state manager hoặc lớp trừu tượng khi chưa có nhu cầu. Không sửa schema chỉ để dọn source, xóa test để đạt kết quả xanh hoặc gộp toàn bộ vào một commit.

## 7. Dự toán model và credits

Tham khảo [bảng giá OpenAI cho Plus, Pro và Business](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) tại thời điểm đánh giá. Kiểm tra lại giá, model có sẵn và hạn mức tài khoản khi bắt đầu. Đơn vị dưới đây là credits cho một triệu token ở tốc độ Standard.

| Model | Input chưa cache | Input đã cache | Output |
|---|---:|---:|---:|
| GPT-6.2 Sol | 50 | 2,5 | 250 |
| GPT-6.2 Astra | 200 | 10 | 1.000 |

Dùng Sol Medium cho code dư và CSS, Sol High cho component, storefront, checkout và admin. Dành Astra High cho phần database, nghiệp vụ phức tạp và review cuối nếu tài khoản hỗ trợ. Ví dụ dùng riêng Sol với 4 triệu input chưa cache, 8 triệu input đã cache và 400.000 output sẽ tốn khoảng 4 × 50 + 8 × 2,5 + 0,4 × 250 = **320 credits**.

| Phương án | Phạm vi | Credits |
|---|---|---:|
| Tiết kiệm | Sol, dọn code, một phần CSS và component, kiểm thử cơ bản | 100–200 |
| Khuyến nghị | Sol và Astra, 8 giai đoạn, rà DB có chọn lọc, kiểm thử theo phạm vi | 300–610 |
| Chuyên sâu | Sol và Astra, rà DB sâu, mở rộng regression và đo hiệu năng | 650–1.200 |

Dự toán giả định chia phiên nhỏ, tận dụng cache và có sửa lỗi hồi quy. Chưa có số liệu tiêu thụ thực tế. Chi phí phụ thuộc lượng context đọc lại, output, số vòng test và tỷ lệ dùng Astra. Credits tiêu thụ có thể nằm trong hạn mức gói. Sau đợt 1, ghi lại mức sử dụng thực tế để cập nhật ngân sách hai đợt sau.
