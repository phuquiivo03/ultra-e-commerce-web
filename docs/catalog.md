# Product Listing Page

## Phạm vi

Trang danh sách sản phẩm dùng dữ liệu mẫu và state phía trình duyệt. Không kết nối Supabase, không có truy vấn database, migration, RLS, RPC, API route, checkout, thanh toán hoặc thao tác tồn kho thật. Dữ liệu 8 sản phẩm Hshop trên trang chủ được giữ riêng; catalogue mới không thay thế dữ liệu đó.

Các route chính:

- `/products`: toàn bộ 48 sản phẩm mẫu.
- `/products/arduino`: danh mục kiểm chứng giao diện ban đầu, 28 sản phẩm.
- `/products/development-boards`: Arduino và ESP32.
- `/products/esp32`: 8 sản phẩm.
- `/products/sensors`: 8 sản phẩm.
- `/products/power`: 4 sản phẩm.
- Bốn danh mục Arduino con cũng có route trực tiếp. Slug không hợp lệ trả về 404.

Header, announcement bar, menu flyout/drawer và footer tiếp tục đến từ root layout. Navigation chính và tìm kiếm header đã được nối vào catalogue. Logo, typography, token màu và nội dung banner trang chủ không thay đổi.

## Các thành phần giao diện

- Breadcrumb có link về các danh mục cha và `aria-current` cho danh mục hiện tại.
- `CollectionBanner` dùng chung cho category header và hỗ trợ kỹ thuật; dùng cùng nền navy, chữ sáng, accent và radius với `LabFeature`. Banner desktop cao 128px ở trang Arduino.
- Điều hướng con hiển thị số lượng từ fixture và thay đổi danh sách sản phẩm.
- `ProductFilterSidebar` có tồn kho, giá mẫu, giá tùy chọn, thương hiệu, nguồn gốc và nhóm thông số theo danh mục. Nhóm có thể thu gọn; danh sách dài có “Xem thêm”.
- `ProductResultsToolbar` có số kết quả, sáu cách sắp xếp có triển khai, grid/list và nút mở bộ lọc trên màn hình nhỏ.
- `ActiveFilterChips` phản ánh URL, xóa được từng điều kiện hoặc tất cả.
- `ProductCard` được mở rộng bằng các props tùy chọn `actions`, `technicalDetails`, `layout`; giao diện và cách dùng cũ ở trang chủ vẫn hoạt động.
- List view trình bày thông số bằng các cột theo nhóm sản phẩm và chuyển thành hàng gọn trên mobile.
- `ProductPagination` dùng 24 sản phẩm/trang, trạng thái disabled và cuộn về khu vực kết quả.
- `MobileFilterDrawer` có draft riêng, bộ đếm kết quả dự kiến, xác nhận áp dụng và hủy bằng nút đóng/Escape. Nhập giá không hợp lệ sẽ chặn áp dụng.
- So sánh tối đa 4 sản phẩm cùng nhóm kỹ thuật; có thanh lựa chọn, bỏ từng sản phẩm, xóa tất cả và bảng so sánh. Hàng khác nhau có nền nhẹ; dữ liệu thiếu hiện “Chưa có dữ liệu”. Bảng trên mobile cuộn trong vùng riêng.
- `ProductVariantDialog` chọn phiên bản và giá trước khi chuyển sang bước chọn số lượng đã có.
- Có empty state, skeleton dùng cho loading boundary và error state nhận callback retry. Không chèn delay hay lỗi giả vào thao tác bình thường.

## Dữ liệu và state

`src/data/catalog/types.ts` khai báo view model frontend. `CatalogProduct` mở rộng `Product` hiện có với slug, danh mục, nguồn gốc, nhóm so sánh, `technicalSpecs`, variants, ngày tạo và độ phổ biến mẫu. Đây không phải schema database.

`mock-products.ts` tạo 48 bản ghi cố định từ seed khai báo ngoài component. Các seed không dùng random hay ngày hiện tại. Giá, SKU có tiền tố `MM-DEMO`, số lượng, thứ hạng và ngày tạo là dữ liệu minh họa. `originalPrice` chỉ xuất hiện ở một số sản phẩm. Sản phẩm có variants hiển thị khoảng giá của các phiên bản còn hàng.

Ảnh được lưu local, dùng `next/image` với `object-fit: contain` và khung tỷ lệ cố định. Chỉ gán ảnh khi khớp model; khi chưa có ảnh thì hiển thị placeholder có nhãn rõ ràng. Nguồn của 29 ảnh bổ sung nằm trong `artifacts/catalog/asset-sources.json`; đây là nguồn ảnh tham chiếu, không phải nguồn giá hoặc tồn kho của fixture.

URL là nguồn state duy nhất cho thao tác duyệt:

```text
/products/arduino?brand=Arduino&logic=5V&stock=1&sort=price_asc&view=list
```

- `category`: danh mục con trực tiếp.
- `q`: tìm tên, SKU hoặc thông số; hỗ trợ tiếng Việt không dấu.
- `brand`, `origin`, `price` và các key kỹ thuật: tham số lặp cho nhiều lựa chọn.
- `stock=1`: chỉ hàng còn tồn.
- `min`, `max`: khoảng giá tùy chọn.
- `sort`, `view`, `page`: sắp xếp, cách hiển thị, phân trang.

`useCatalogState` dùng URL và `useSyncExternalStore` để checkbox phản hồi đồng bộ; history vẫn tích hợp với Next và Back/Forward. Các giá trị không hợp lệ được loại bỏ; trang vượt giới hạn được đưa về trang cuối có dữ liệu. Thay bộ lọc/sắp xếp/danh mục về trang 1; đổi view giữ nguyên trang. Không tạo request dữ liệu cho thao tác lọc.

Hàm thuần ở `src/lib/catalog.ts` xử lý lọc OR trong từng nhóm, AND giữa các nhóm, facets, sắp xếp, phân trang và chuẩn hóa URL. Giá của variants được xét theo từng phiên bản còn hàng. Bộ lọc kỹ thuật và list columns được khai báo bằng cấu hình typed, không hardcode sidebar Arduino.

Giỏ và wishlist của PLP nằm trong `StorefrontInteractions demo` riêng tại products layout. Chúng tồn tại khi chuyển giữa các route products, không ghi vào giỏ header hoặc giỏ trang chủ. Thêm lại cùng SKU/phiên bản sẽ cộng số lượng. Các phép thử trình duyệt xác nhận giỏ trang chủ vẫn giữ số lượng riêng khi chuyển vào catalogue.

## File mới và file điều chỉnh

| Nhóm                     | File/thư mục                                                                                                       | Vai trò                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Route mới                | `src/app/products/page.tsx`, `[category]/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`                       | Listing tái sử dụng, metadata, static params, demo store và boundaries                                                 |
| Style mới                | `src/app/products/catalog.css`                                                                                     | Layout PLP, filter, grid/list, dialog và responsive; chỉ dùng token có sẵn                                             |
| UI mới                   | `src/components/catalog/`                                                                                          | Page shell, client orchestration, URL hook, toolbar, filters, chips, pagination, states, variant và comparison dialogs |
| Banner dùng chung mới    | `src/components/collection-banner.tsx`                                                                             | Category header và technical support                                                                                   |
| Navigation mới           | `src/components/primary-navigation.tsx`                                                                            | Active link theo pathname, giữ header là Server Component                                                              |
| Dữ liệu mới              | `src/data/catalog/types.ts`, `mock-categories.ts`, `mock-products.ts`, `mock-filter-config.ts`, `mock-images.json` | Frontend contracts, fixtures và cấu hình kỹ thuật                                                                      |
| Logic mới                | `src/lib/catalog.ts`                                                                                               | Hàm thuần, độc lập presentation                                                                                        |
| Ảnh mới                  | `public/products/catalog/`                                                                                         | 29 ảnh local khớp model                                                                                                |
| Shared card điều chỉnh   | `product-card.tsx`, `product-card-controls.tsx`, `product-illustration.tsx`                                        | Tái sử dụng card, wishlist, ảnh, chọn số lượng; thêm extension points cho PLP                                          |
| Shared state điều chỉnh  | `storefront-interactions.tsx`                                                                                      | ID dialog duy nhất cho nhiều provider và nhãn demo                                                                     |
| Điều hướng điều chỉnh    | `site-header.tsx`, `src/data/category-tree.ts`                                                                     | Nối route catalogue, giữ cấu trúc flyout hiện có                                                                       |
| Token/type bổ sung       | `src/app/globals.css`, `src/components/ui/icon.tsx`, `src/data/storefront.ts`                                      | Style placeholder, icon hiện có từ Lucide, trường giá tùy chọn; không đổi theme                                        |
| Kiểm tra mới             | `tests/catalog.test.mjs`, `tests/load-typescript.mjs`                                                              | Node test runner, không thêm framework test                                                                            |
| Kiểm tra trình duyệt mới | `scripts/validate-catalog.mjs`, `scripts/validate-catalog-responsive.mjs`                                          | Playwright/Axe, tương tác và ảnh responsive                                                                            |
| Lệnh điều chỉnh          | `package.json`                                                                                                     | Bổ sung lệnh test; không thêm dependencies                                                                             |
| Bàn giao                 | `docs/catalog.md`, `artifacts/catalog/`, `README.md`                                                               | Hướng dẫn, kết quả và ảnh                                                                                              |

## Chạy kiểm tra

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

17 bài kiểm tra logic bao phủ dữ liệu, phân cấp danh mục, OR/AND, khoảng giá và variants, tìm không dấu, sáu cách sắp xếp, pagination, URL, facets, chips, nhóm kỹ thuật và việc giữ palette hiện có.

Hai script trình duyệt dùng Playwright và `@axe-core/playwright` cài ngoài repo, mặc định đọc `/tmp/machmo-validation/node_modules`. Có thể trỏ đến bộ công cụ đã cài bằng `VALIDATION_TOOLS_DIR`. Mặc định dùng server production tại cổng 3108; đặt `CATALOG_BASE_URL` nếu dùng cổng khác.

```bash
npm run start -- --port 3108
# Trong terminal khác:
npm run test:catalog:browser
npm run test:catalog:responsive
```

`interactions.json` ghi 17 luồng trình duyệt: lọc nhiều lựa chọn, giá sai/đúng, chips, phân trang, giữ trang khi đổi view, đổi nhóm kỹ thuật, empty state, reload/Back/Forward, sáu cách sắp xếp, wishlist, giỏ độc lập, giới hạn so sánh, variant→số lượng, route/404, draft mobile, focus/Escape và tìm kiếm header. Không có lỗi runtime hoặc request Supabase/API trong các luồng đã kiểm tra.

`accessibility.json` chứa kết quả Axe theo WCAG A/AA trên desktop, dialog so sánh và drawer mobile. Đây là kiểm tra tự động, không thay thế audit WCAG thủ công đầy đủ.

`responsive.json` và ảnh kiểm chứng ở 1920, 1440, 1280, 1024, 768, 390 và 360px. Grid tương ứng 5/5/4/3/3/2/2 cột, sidebar chuyển thành drawer dưới 1024px. Cả grid và list không tràn ngang.

Ảnh tham khảo:

- `artifacts/catalog/arduino-1440.png`, `arduino-390.png`: trang Arduino.
- `products-1440.png`, `products-390.png`: khu vực sản phẩm.
- `list-1440.png`, `list-390.png`: list view.
- `mobile-filter-390.png`: drawer bộ lọc.
- `comparison-1440.png`, `comparison-390.png`, `comparison-360.png`: so sánh.
- `variant-1440.png`: chọn phiên bản.

## Giới hạn và điểm tích hợp sau này

- Catalogue PLP là demo; giá, SKU, tồn kho và độ phổ biến không phải dữ liệu kinh doanh. Giao diện đã ghi rõ điều này.
- Giỏ, wishlist và lựa chọn so sánh không lưu sau reload; bộ lọc/sắp xếp/trang/view được khôi phục từ URL. So sánh giới hạn trong danh mục đang duyệt và nhóm kỹ thuật tương thích.
- Những sản phẩm chưa có ảnh khớp model dùng placeholder có chủ đích.
- Chưa có trang chi tiết sản phẩm riêng; tiếp tục dùng hộp xem nhanh hiện có.
- Chưa có persistence, xác thực, giữ hàng, đặt hàng hay thanh toán.
- Khi có backend, thay nguồn `mockCatalogProducts` tại `CatalogPage` bằng một repository/adapter trả về `CatalogProduct[]`, map danh mục và thông số vào cấu hình hiện có. Những hàm lọc/sort/pagination có thể được thay bởi truy vấn tương đương khi cần, vẫn giữ hợp đồng URL và props presentation.
- Tách adapter giỏ/wishlist tại products layout khi được phép tích hợp thao tác thật. Dialog lựa chọn phiên bản và số lượng đã có payload rõ ràng; hiện tại chúng chỉ cập nhật state local.

Không có thay đổi database, migration, RLS, RPC hoặc backend API trong lần triển khai này.
