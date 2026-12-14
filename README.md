# VOLT Store — Supabase V2 storefront

Giao diện storefront Next.js App Router cho cửa hàng linh kiện điện tử và robotics. Layout trang chủ tham khảo Hshop.vn, còn màu sắc và typography tuân theo `style.md`.

## Chạy dự án

```bash
npm ci
# Cấu hình .env.local theo .env.example (Supabase Cloud dev riêng)
npm run db:plan
npm run db:migrate
npm run dev
```

Các lệnh kiểm tra:

```bash
npm run lint
npm run typecheck
npm run build
```

## Email xác nhận đơn hàng

Checkout gửi email qua Resend sau khi đơn hàng đã được lưu thành công. Cấu hình `RESEND_API_KEY` và `RESEND_FROM_EMAIL="VOLT Store <dia-chi@domain-da-xac-minh>"` trong `.env.local`; có thể thêm `RESEND_REPLY_TO` để nhận phản hồi. Khi deploy, thêm các biến này vào môi trường chạy ứng dụng. `next dev` dùng mặc định `VOLT Store <onboarding@resend.dev>` nếu chưa cấu hình người gửi; địa chỉ thử nghiệm này chỉ gửi tới email của chủ tài khoản Resend. Bản chạy production yêu cầu cấu hình người gửi rõ ràng.

Email gửi tới địa chỉ khách nhập ở checkout, dùng thông tin người nhận đã được RPC `create_order` kiểm tra, cùng sản phẩm và giá từ snapshot đơn hàng trả về. RPC đối chiếu request hash khi checkout gửi lại để bảo đảm thông tin người nhận khớp đơn đã lưu. Đơn không có email được bỏ qua. Cả COD và chuyển khoản đều nhận xác nhận đặt hàng; email không xác nhận đã thanh toán. Lỗi gửi mail được ghi log phía server cùng ID đơn và không làm thất bại đơn đã lưu.

`src/lib/email/send-email.ts` là module gửi mail dùng chung, nhận nội dung `subject`, `html`, `text`, người nhận `to`, cùng các tùy chọn `from`, `replyTo`, `tags`, `idempotencyKey`; module này chỉ được import từ server. Mẫu email thuần nằm ở `src/lib/email/templates/`, còn nghiệp vụ gửi xác nhận nằm ở `src/lib/server/order-email.ts`. Các use case mới có thể thêm template riêng rồi gọi `sendEmail()` mà không phụ thuộc checkout.

Khi chạy `npm run dev`, trang chủ có form **Gửi thử email** bên dưới phần tiện ích. Nhập email và bấm **Gửi thử** để kiểm tra trực tiếp qua module gửi mail dùng chung; form báo thành công hoặc lỗi cấu hình ngay tại chỗ. API `/api/email/test` chỉ nhận yêu cầu từ cùng máy chủ local trong development và trả 404 khi chạy production hoặc trên Vercel.

Email chạy qua Next.js `after()` với tối đa 3 lần gửi cho lỗi tạm thời và timeout 5 giây mỗi lần. Khóa `order-confirmation/<order-id>` ngăn email trùng khi checkout được gửi lại trong cửa sổ 24 giờ của Resend. Đây là tác vụ nền trong request, chưa có hàng đợi bền vững: nếu tiến trình bị dừng hoặc hết lượt thử, cần gọi lại nghiệp vụ gửi phía server; gửi lại sau 24 giờ có thể tạo email mới. Không có API gửi mail công khai.

## Cấu trúc chính

Trang danh sách sản phẩm mới: `/products/arduino` (kiểm chứng giao diện) và `/products` (toàn bộ catalogue mẫu). Tài liệu về UI, dữ liệu, file thay đổi, kiểm thử và điểm tích hợp backend sau này: [docs/catalog.md](docs/catalog.md).

- `src/app/`: route trang chủ, metadata và design system CSS.
- `src/components/`: header/footer và các section sản phẩm, danh mục, đánh giá.
- `src/data/storefront.ts`: dữ liệu minh họa cho sản phẩm, thương hiệu và nhận xét.
- `src/components/storefront-interactions.tsx`: trạng thái demo dùng chung cho yêu thích, giỏ hàng và hộp xem nhanh.
- `src/lib/format.ts`: định dạng tiền Việt Nam dùng chung.
- `artifacts/ui-refactor/`: ảnh trước/sau và kết quả kiểm tra giao diện.
- `layout.md`: ghi chú layout tham khảo cho trang chủ.
- `.agents/skills/react-best-practices/`: skill React best practices cài cho workspace.

> Local dùng Supabase Cloud dev riêng (`pdmmvycduisakgnfdqhk`, `MACHMO_ENV=dev`); staging dùng `sumcrmxjwtsukqdsiaoy`. Không cần Docker và không dùng chung database. Xem [môi trường database và CI/CD](docs/database-environments.md), [cấu hình local](docs/local-staging.md) và [quy tắc database](docs/supabase-v2.md). Push `main` tự áp dụng migration lên staging. Các phần UI bên dưới là lịch sử triển khai.

## Refactor storefront — 30/11/2026

Giao diện cũ đặt sản phẩm sau hero, cam kết dịch vụ và danh mục lớn: thẻ đầu tiên ở khoảng 1.400px trên desktop 1440px. Hero cao 478px, hàng danh mục 68px, tiêu đề và khoảng cách section lớn; tìm kiếm chỉ gửi query mà chưa xử lý kết quả. Giỏ hàng hiển thị số 2 cố định, các liên kết sản phẩm chưa có đích thực tế và các thống kê cộng đồng chưa có nguồn xác thực.

Thứ tự mới: thông báo → header/tìm kiếm → điều hướng → sidebar/hero → tiện ích hỗ trợ → sản phẩm nổi bật → danh mục → bộ sưu tập cảm biến → banner dụng cụ → thương hiệu → hướng dẫn kỹ thuật → footer.

- Thanh thông báo 30px, header desktop 80px, navigation 46–48px, sidebar 250px với hàng 40px; hero desktop khoảng 343px. Container tối đa 1440px, section cách nhau 32–40px.
- Dùng tiêu đề “Sản phẩm nổi bật” vì dữ liệu không có xếp hạng bán chạy hay ngày nhập hàng. Bỏ số lượng linh kiện, số năm kinh nghiệm, thống kê đánh giá và nhận xét demo khỏi homepage. Thay các cam kết giao hàng/bảo hành chưa có chính sách xác thực bằng tiện ích tìm kiếm, tư vấn và hướng dẫn có thể truy cập.
- Product card dùng ảnh sản phẩm local được snapshot từ các trang sản phẩm công khai của Hshop.vn, cùng tên/model, giá, SKU, trạng thái tồn kho và thông số đã có trên nguồn. Dữ liệu giữ `sourceUrl` để truy xuất lại trang gốc; giá và tình trạng cần được làm mới trước khi dùng production.
- Giữ nguyên cả 7 token màu trong `:root`, logo và Be Vietnam Pro. Không thêm giá trị hex; màu chính dành cho thao tác, nền trung tính và border tạo phân cấp. Chữ tối trên nền primary đáp ứng tương phản tốt hơn chữ trắng ở kích thước nhỏ. Không dùng shadow, blur hoặc thư viện animation.
- Điều hướng danh mục truy cập được bằng Enter/Tab/Escape; mobile giữ các liên kết điều hướng chính và quyền truy cập tài khoản. Flyout và drawer nhiều cấp được mô tả chi tiết ở phần cuối. Dialog native cung cấp focus containment và đóng bằng Escape. Có skip link, focus outline và reduced-motion.
- Trang chủ, product card, các bộ sưu tập và bộ lọc là Server Components. Client Components chỉ phụ trách menu và tương tác demo. Client provider nhận nội dung server qua `children`, không biến toàn bộ homepage thành client component.
- Tìm kiếm qua `q`, lọc qua `category`/`brand` trên route `/` hiện tại. Tìm theo tên, model, thương hiệu và các thông số đang có; bỏ dấu tiếng Việt và chuẩn hóa ký tự như I²C/I2C. Next Form/Link giữ trạng thái chọn sản phẩm khi chuyển kết quả. Đọc `searchParams` khiến route homepage render theo request để trả đúng kết quả; không thêm API, truy vấn hoặc thay đổi hợp đồng backend.
- Giỏ hàng/yêu thích vẫn là tương tác demo trong bộ nhớ. Đồng bộ trạng thái thẻ với badge header và dialog; xem nhanh thay cho hash sản phẩm không có đích. Không thêm checkout hoặc lưu đơn hàng.

### File và component thay đổi

| Nhóm | File |
| --- | --- |
| Trang và design system | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css` |
| Điều hướng và tương tác | `src/components/site-header.tsx`, `src/components/site-footer.tsx`, `src/components/category-navigation.tsx` (mới), `src/components/storefront-interactions.tsx` (mới) |
| Bố cục storefront | `src/components/home/hero-section.tsx`, `service-strip.tsx`, `product-shelf.tsx`, `product-grid.tsx`, `category-grid.tsx`, `lab-feature.tsx`, `brand-strip.tsx`, `technical-guides.tsx` (mới) |
| Sản phẩm và tiện ích | `src/components/product-card.tsx`, `product-card-controls.tsx`, `product-illustration.tsx`, `src/components/ui/icon.tsx`, `src/data/storefront.ts`, `src/lib/format.ts` (mới) |
| Bàn giao | `README.md`, `artifacts/ui-refactor/` |

### Kiểm tra

Đã kiểm tra bằng Chrome headless/Playwright tại 1920, 1440, 1280, 1024, 768, 390 và 360px. Không tràn ngang hoặc cắt nút; lưới tương ứng 6/6/4/4/3/2/2 cột. Ở desktop 1440px, thẻ đầu tiên bắt đầu khoảng 671px, hiển thị phần ảnh trong viewport 800px. Mobile dùng menu thu gọn và lưới hai cột; tên sản phẩm có thể lên ba dòng để giữ mã kỹ thuật.

Kiểm tra luồng tìm kiếm, bộ lọc, thương hiệu không có sản phẩm, trạng thái rỗng, hộp giỏ/yêu thích, tổng giá, xem nhanh, bàn phím và reduced-motion. Axe kiểm tra các quy tắc WCAG 2/2.1/2.2 AA tự động ở desktop/mobile; không thay thế kiểm tra WCAG thủ công đầy đủ. Không có bộ test sẵn trong dự án. Công cụ kiểm tra cài riêng tại `/tmp`, không thay đổi dependencies hay lockfile của repo.

- `npm run lint`: PASS.
- `npm run typecheck`: PASS.
- `npm run build`: PASS (Next.js 16.4.6).

Lượt kiểm tra cuối chạy trên bản production với Chrome headless; không ghi nhận lỗi runtime trên trình duyệt.

Ảnh: `artifacts/ui-refactor/before-1440.png`, `before-390.png`, `after-1440.png`, `after-390.png`, cùng ảnh sau ở các kích thước còn lại. Số đo và kiểm tra chi tiết: `before-metrics.json`, `after-metrics.json`, `accessibility.json`, `interaction-checks.json`, `design-token-check.json`, `validation-results.json`.

### Dữ liệu còn thiếu

- Ảnh sản phẩm hiện là bản local lấy từ Hshop.vn để tránh phụ thuộc hotlink; cần xác nhận quyền sử dụng và cơ chế đồng bộ trước khi đưa vào vận hành. `next/image` giữ kích thước ổn định cho lưới sản phẩm.
- Chưa có số lượng tồn kho, biến thể, giá theo số lượng, datasheet, ngày nhập hàng hoặc dữ liệu bán chạy: chỉ hiển thị khi được cung cấp từ nguồn đáng tin cậy.
- Chưa có API autocomplete/search backend. Không dựng autocomplete giả; tìm kiếm hiện hoạt động trên catalogue tĩnh và đã chuẩn bị trường SKU tùy chọn. Loading/error cho autocomplete cần triển khai cùng API thực; dữ liệu hiện tại không gọi mạng để lấy sản phẩm.
- Chưa có chính sách dịch vụ xác thực, auth, checkout, lưu giỏ hoặc trang chi tiết sản phẩm/danh mục/thương hiệu. Account/support hiện dẫn tới thông tin liên hệ như bản gốc; các liên kết footer chính sách vẫn là placeholder. Cây danh mục con đã được bổ sung theo yêu cầu tiếp theo; xem phần Category flyout bên dưới.
- Các hướng dẫn kỹ thuật ngắn nằm trực tiếp trong homepage; chưa có CMS/bài viết riêng. Newsletter và nhận xét demo không hiển thị do chưa có dịch vụ đăng ký hoặc dữ liệu đánh giá xác thực; component gốc vẫn được giữ trong repo.

Bước tiếp theo: kết nối catalogue và chính sách thật, xác thực dữ liệu tồn kho/biến thể, bổ sung ảnh cùng API tìm kiếm và các luồng mua hàng trước khi đưa vào vận hành.


## Category flyout và drawer

Cây danh mục ba cấp được tạo theo yêu cầu của chủ cửa hàng, dựa trên các sản phẩm demo đang có: ESP32, Arduino, OLED, BME680, LoRa, kit robot, đồng hồ và trạm hàn. Đây là taxonomy cho catalogue tĩnh, chưa phải dữ liệu lấy từ database. `Nguồn & phụ kiện` giữ dạng liên kết không có con vì chưa có sản phẩm tương ứng.

- `src/data/category-tree.ts` cung cấp `CategoryNode` nhẹ gồm id, tên, href, icon và children. Header và hero đọc qua cùng `getCategoryTree()` được memoize bằng React cache. Không thêm request API, truy vấn N+1 hoặc truyền collection sản phẩm vào menu. Các href con dùng bộ lọc `category` + `q` của route `/` hiện tại; không tạo route hoặc hợp đồng API mới.
- `src/components/category-navigation.tsx` chọn sidebar cố định trên homepage desktop, overlay navbar trên các route khác và drawer ở màn hình nhỏ/thiết bị cảm ứng. Navbar homepage đưa focus vào sidebar thay vì mở thêm bản sao. Mọi state nằm trong từng instance; khi đổi pathname, instance được tạo lại và các timer được dọn.
- `src/components/category-desktop-menu.tsx` dùng chung hàng danh mục, nhóm con và liên kết. Loại bỏ tiêu đề lặp trong sidebar, chỉ có chevron khi có children; tên danh mục cha vẫn là liên kết độc lập, nút chevron dùng để mở con bằng bàn phím.
- Flyout định vị tuyệt đối sát cạnh phải sidebar, phủ lên hero và không thay đổi kích thước bố cục. Nội dung chia cột theo các nhóm con, hỗ trợ các cấp sâu hơn và có liên kết “Xem tất cả” trỏ tới danh mục cha.
- Mở sau 180ms, đóng sau 300ms. `src/components/category-menu-aim.ts` kiểm tra hướng đi trong tam giác từ con trỏ tới cạnh panel: khi đi chéo về phía panel, trì hoãn đổi mục 300ms, đánh giá lại trong tối đa 800ms. Di chuyển vào panel hoặc trở lại menu sẽ hủy timer đóng/đổi mục; thoát vùng sẽ hủy timer mở. Không prefetch các route danh mục khi hover.
- `src/components/category-drawer.tsx` dùng dialog native trên mobile/tablet và cả màn hình lớn với con trỏ cảm ứng. Chạm nhóm để vào cấp con, quay lại bằng nút Back, truy cập danh sách sản phẩm của cấp hiện tại bằng “Xem tất cả”. Khóa cuộn nền khi mở và khôi phục khi đóng; Escape và nút đóng trả focus cho trigger.
- Tab/Shift+Tab không bị giữ trong flyout desktop. Arrow Up/Down, Home/End di chuyển danh mục cha; Arrow Right hoặc Enter trên nút chevron mở và chuyển focus vào panel; Arrow Left quay lại cha; Escape đóng panel và khôi phục focus phù hợp. Escape cũng hoạt động với panel được mở bằng hover khi focus nằm ngoài menu.
- CSS chỉ dùng token và palette hiện có. Animation fade/translate 140ms tôn trọng reduced-motion. `src/components/home/hero-section.tsx` và `src/components/site-header.tsx` dùng chung component với dữ liệu được truyền từ server. Không đổi database, RLS hoặc logic đơn hàng.

Kiểm tra, số đo và ảnh minh họa lưu tại `artifacts/category-menu/`. Repo chỉ có route homepage và trang 404; hành vi navbar ngoài homepage được kiểm tra trên layout 404, cùng component sẽ áp dụng cho các route mới dùng root layout này. Khi kết nối backend, thay nguồn trong `getCategoryTree()` bằng query cây danh mục nhẹ và chính sách cache/revalidation của nguồn đó; hiện chưa có cơ chế database để tái sử dụng.


Kết quả cuối cho category menu: `npm run lint`, `npm run typecheck`, `npm run build` đều PASS. Kiểm tra Chrome trên bản production đạt ở 1920, 1440, 1280, 1024, 768, 390 và 360px, không tràn ngang hoặc đổi kích thước hero khi mở flyout. Các kiểm tra chuyển nhanh, đi chéo qua hai danh mục, rời/quay lại panel, timer mở bị hủy bởi Escape, focus nằm ngoài menu, Tab thoát desktop, route cha/con và drawer cảm ứng ba cấp đều đạt. Cả 20 liên kết nhóm/con khớp sản phẩm đang có. Không có request API/RSC do hover và không có lỗi runtime. Axe không phát hiện lỗi trong các quy tắc WCAG A/AA được quét khi flyout desktop và drawer mobile đang mở; đây không phải chứng nhận WCAG đầy đủ.

Ảnh: `artifacts/category-menu/desktop-1440.png`, `navbar-overlay-1440.png`, `mobile-third-level-390.png` và `responsive-{width}.png`. Kết quả chi tiết: `validation.json`, `build-results.json`, `source-check.json` trong cùng thư mục. Dependencies và toàn bộ token màu giữ nguyên.
