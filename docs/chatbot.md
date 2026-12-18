# Thiết kế chatbot tư vấn VOLT Store

Tài liệu đề xuất triển khai chatbot tư vấn linh kiện cho website hiện tại, với catalog khoảng 50 sản phẩm. Chatbot sử dụng model AI qua API bên ngoài và các hàm đọc dữ liệu public dùng chung với storefront.

Triển khai sử dụng Google Gemini API (AI Studio), gọi REST trực tiếp, model mặc định `gemini-3.1-flash-lite`. Có thể đổi bằng `CHAT_MODEL`. Các giới hạn dưới đây là giá trị khởi đầu, cần hiệu chỉnh bằng số liệu staging và Usage của Vercel.

## Mục tiêu và phạm vi phiên bản đầu

- Tìm sản phẩm theo tên, mã linh kiện, danh mục, khoảng giá và nhu cầu sử dụng.
- Giải thích thông số, so sánh tối đa ba sản phẩm và đề xuất linh kiện cho một dự án nhỏ.
- Tra cứu bài viết, dự án đã xuất bản và dẫn khách đến trang nguồn.
- Trả lời bằng tiếng Việt, hiển thị liên kết sản phẩm để khách tiếp tục mua hàng.

Giỏ hàng, thanh toán và tra cứu đơn hàng tiếp tục đi qua giao diện cùng cơ chế xác thực hiện có. Phiên bản đầu chỉ cấp tool đọc dữ liệu public cho model.

## Kiến trúc

```mermaid
sequenceDiagram
    participant U as Khách hàng
    participant UI as Chat UI
    participant API as POST /api/chat
    participant AI as Nhà cung cấp AI
    participant T as Public tools
    participant C as Next.js Data Cache
    participant DB as Supabase

    U->>UI: Mở chatbot và gửi câu hỏi
    UI->>API: Lịch sử giới hạn và tin nhắn mới
    API->>API: Kiểm tra origin, dữ liệu, quota
    API->>AI: System prompt, lịch sử và tool schemas
    AI-->>API: Yêu cầu gọi tool
    API->>T: Xác thực tên và tham số tool
    T->>C: Đọc dữ liệu public
    opt Cache miss hoặc tham số tìm kiếm mới
        C->>DB: Truy vấn dữ liệu
        DB-->>C: Kết quả public
    end
    C-->>T: Dữ liệu
    T-->>API: Kết quả rút gọn
    API->>AI: Kết quả tool
    AI-->>API: Nội dung trả lời dạng stream
    API-->>UI: Stream câu trả lời và nguồn
    UI-->>U: Nội dung và thẻ sản phẩm
```

Một request chat được xử lý trong một Route Handler. Tool gọi trực tiếp các hàm server của dự án để tận dụng cache và giảm các lượt HTTP nội bộ qua proxy.

API key AI chỉ tồn tại phía server. Toàn bộ tool được khai báo cố định trong mã nguồn.

## Tích hợp với source hiện tại

| Thành phần | Tận dụng |
|---|---|
| Catalog cache | `src/lib/catalog/cache.ts`, tag `public-catalog`, thời gian làm mới dự phòng 24 giờ |
| Sản phẩm public | `getPublicCatalog`, `getCatalogByIds`, `getDetail` trong `src/lib/catalog/queries.ts` |
| Tìm kiếm storefront | `searchPublicCatalog`, giữ thứ hạng gần đúng và bộ lọc theo biến thể của PostgreSQL |
| Bài viết và dự án | Các hàm truy vấn public trong `src/lib/blog/queries.ts` |
| Rate limit | `rateLimit` và RPC `consume_rate_limit` hiện có |
| Kiểm tra request | `checkOrigin`, `readJson`, `RequestError` và `publicError` |
| Giao diện | Gắn nút chat tại layout storefront dùng chung sau khi xác định layout phù hợp |

Cache hiện tại lưu sản phẩm theo từng trang nhỏ và lưu chi tiết theo slug. Cache HIT tránh truy vấn lại dữ liệu catalog tương ứng. Từ khóa hoặc bộ lọc mới trong `searchPublicCatalog` vẫn cần PostgreSQL lần đầu. Rate limit cũng sử dụng database cho mỗi lượt chat.

Tool tìm kiếm chatbot ưu tiên lọc trên `getPublicCatalog()` vì catalog nhỏ. Tìm tên, SKU, MPN theo chuỗi chuẩn hóa chữ thường và dấu tiếng Việt, đồng thời đối chiếu SKU/MPN của biến thể. Xếp mã khớp hoàn toàn trước, sau đó tên khớp, cuối cùng mã chứa từ khóa. Mỗi bộ điều kiện về giá, tồn kho và thông số phải khớp trên cùng một biến thể đang hoạt động. Giữ giá tiền ở dạng số nguyên VND.

Khi không có kết quả, tool trả danh sách rỗng. Chatbot hỏi thêm thông tin hoặc đưa liên kết tìm kiếm storefront. Cách tìm kiếm này có thể cho thứ hạng khác thuật toán gần đúng PostgreSQL hiện tại. Các trang và API tìm kiếm storefront tiếp tục sử dụng thuật toán hiện có.

## Tool contract

| Tool | Tham số | Kết quả và giới hạn |
|---|---|---|
| `searchProducts` | `query` tối đa 160 ký tự, `categorySlug`, `minPrice`, `maxPrice`, `inStock` tùy chọn | Tối đa 5 sản phẩm phù hợp từ catalog cache |
| `getProducts` | `slugs` từ 1 đến 3 phần tử, mỗi phần tử tối đa 140 ký tự | Thông số, biến thể, giá, tài liệu và sản phẩm liên quan được giới hạn kích thước |
| `listContent` | `collection` thuộc `articles` hoặc `projects`, `type` tùy chọn | Trang đầu tối đa 5 bài đã xuất bản từ hàm đọc public hiện có |
| `getContent` | `collection`, `slug` tối đa 140 ký tự | Nội dung một bài đã xuất bản, tối đa 6.000 ký tự văn bản thuần |

`listContent` chỉ hỗ trợ phân loại sẵn có của dự án. Nếu bổ sung tìm toàn văn bài viết, cần thiết kế riêng khả năng tìm kiếm đó.

DTO sản phẩm gửi cho model gồm `id`, `slug`, `name`, `sku`, `href`, `image`, `price`, `priceMax`, `availability` và thông số cần cho câu hỏi. Các tool đọc chi tiết giới hạn tối đa 10 biến thể và 20 thông số mỗi sản phẩm, đánh dấu rõ khi kết quả bị cắt. Khoảng giá phải phản ánh đầy đủ tập biến thể phù hợp trước khi cắt danh sách hiển thị.

Tool chỉ xuất dữ liệu qua Supabase client public chịu RLS. Bộ ánh xạ DTO chọn rõ từng trường, loại bỏ metadata quản trị, bằng chứng nội bộ, thông tin người dùng và dữ liệu nhà cung cấp riêng tư. HTML được chuyển thành văn bản thuần trước khi đưa vào prompt.

Các liên kết sản phẩm và bài viết do server tạo từ ID/slug đã đọc được. Model chỉ tham chiếu ID nguồn đã có trong kết quả tool. Server kiểm tra lại các tham chiếu trước khi hiển thị thẻ sản phẩm.

## API và streaming

`POST /api/chat` nhận JSON với `requestId` dạng UUID và `messages`. Chỉ chấp nhận role `user` và `assistant` với nội dung văn bản. Server tự tạo system prompt, tool definitions và tool results cho lượt hiện tại.

Ví dụ request

```json
{
  "requestId": "b0db7be0-0458-4cb1-a58d-6463bf46c66a",
  "messages": [
    { "role": "user", "content": "Tìm board ESP32 dưới 200.000 đồng" }
  ]
}
```

Giới hạn body 16 KB, tối đa 10 tin nhắn và 2.000 ký tự mỗi tin nhắn. Tin cuối cùng phải có role `user` và nội dung sau khi trim còn ít nhất một ký tự. Nếu lịch sử vượt ngân sách token, bỏ các cặp hội thoại cũ nhất, giữ câu hỏi hiện tại và các chỉ dẫn server.

Response thành công sử dụng SSE với các loại sự kiện sau.

| Sự kiện | Nội dung |
|---|---|
| `status` | Trạng thái hiển thị như đang tìm sản phẩm |
| `delta` | Đoạn văn bản mới |
| `sources` | Nguồn public và thẻ sản phẩm đã được server xác minh |
| `done` | `requestId`, trạng thái hoàn tất hoặc bị giới hạn |
| `error` | Mã lỗi public và thông báo có thể hiển thị |

Response dùng `Cache-Control: private, no-store`. Trước khi stream bắt đầu, lỗi trả JSON với HTTP status phù hợp. Sau khi đã stream, lỗi trả qua sự kiện `error`, sau đó đóng kết nối. Mỗi kết nối có một sự kiện kết thúc logic, client xử lý trường hợp kết nối mất đột ngột.

| HTTP status | Trường hợp |
|---|---|
| 400 | Lịch sử, role hoặc tham số không hợp lệ |
| 403 | Origin bị từ chối |
| 413 | Body quá lớn |
| 429 | Vượt giới hạn lượt chat |
| 503 | Chatbot tạm tắt, quota tổng đã hết hoặc dịch vụ phụ thuộc lỗi |
| 504 | Hết thời gian trước khi bắt đầu stream |

`requestId` phục vụ đối chiếu log. Mỗi lần gửi lại là một lượt được tính quota. UI khóa gửi trùng khi request đang chạy và yêu cầu thao tác rõ ràng để thử lại sau lỗi.

## Điều phối model và giới hạn tài nguyên

| Tham số | Giá trị khởi đầu |
|---|---|
| Model | Google `gemini-3.1-flash-lite`, hỗ trợ tool calling và streaming |
| Vòng gọi model | Tối đa 3 lần trong một request |
| Tổng tool executions | Tối đa 3 trong một request, tính cả tool chạy song song |
| Output mỗi lần gọi model | Tối đa 800 tokens |
| Tổng output tối đa theo cấu hình | 2.400 tokens cho ba lần gọi |
| Ngân sách input mỗi lần gọi | Tối đa 8.000 tokens, gồm system prompt, tool schemas và tool results |
| Timeout toàn request | 20 giây, truyền thời gian còn lại cho các tác vụ con |
| Rate limit theo IP | 5 lượt/phút |
| Quota toàn hệ thống | 500 request được chấp nhận/ngày theo UTC |
| Kết nối trên UI | Một request đang chạy mỗi tab |

Trước khi thực thi một nhóm tool song song, server kiểm tra tổng số tool còn được phép chạy. Lần gọi model cuối cùng chỉ tạo câu trả lời từ dữ liệu đã có. Khi thiếu dữ liệu, chatbot nêu phần chưa xác minh và mời khách bổ sung thông tin.

Dùng `AbortController` để dừng provider khi hết hạn hoặc client ngắt kết nối, đồng thời chặn các vòng gọi tiếp theo. Nếu một truy vấn Supabase không hỗ trợ hủy trong đường gọi hiện có, bỏ qua kết quả trễ và ghi nhận thời gian thực tế.

Rate limit theo IP dùng header proxy tin cậy hiện có. Quota tổng dùng cùng RPC `consume_rate_limit` với bucket riêng gồm môi trường, dự án và ngày UTC, thực hiện atomic phía database. Quota được giữ trước khi gọi provider và tính cả lượt provider lỗi để hạn chế spam thử lại. Nếu kiểm tra quota thất bại, trả lỗi tạm thời trước khi gọi model.

Giới hạn 500 lượt/ngày tương ứng tối đa 15.000 request trong tháng 30 ngày. Một lượt có thể sinh ba request đến nhà cung cấp model. Thời gian chờ, số token và tài nguyên Vercel cần đo thực tế. Thiết lập hạn mức chi phí riêng tại provider nếu dịch vụ đó hỗ trợ, đồng thời theo dõi usage token mà provider trả về.

## Giao diện và khả năng truy cập

Nút chat nhỏ xuất hiện trên các trang storefront, đặt tránh nút mua hàng, giỏ hàng và nội dung quan trọng trên mobile. Module chat được tải động khi khách mở. Việc mở hộp chat chưa khởi tạo request AI.

Panel gồm tiêu đề, nút đóng, danh sách tin nhắn, ô nhập và nút gửi. Khi đang chạy có nút dừng, trạng thái tìm dữ liệu và nội dung cập nhật dần. Khi lỗi hoặc chạm quota, giữ bản nháp và cung cấp liên kết tìm kiếm sản phẩm.

Dùng dialog có nhãn, điều khiển được bằng bàn phím, Escape để đóng, focus quay về nút mở. Thông báo tiến trình bằng live region có giới hạn tần suất. Tránh đọc lại toàn bộ câu trả lời ở mỗi chunk. Thẻ sản phẩm có tên, khoảng giá, ảnh với alt text và liên kết tới trang chi tiết.

Lịch sử giữ trong state của tab và giới hạn theo contract API. Khi điều hướng giữa các trang storefront, panel giữ hội thoại nếu layout dùng chung còn được mount. Tải lại trang bắt đầu phiên mới.

## Quy tắc trả lời và bảo vệ dữ liệu

- Giá, tồn kho, mã sản phẩm và thông số cụ thể phải dựa trên kết quả tool của lượt hiện tại. Lịch sử do client gửi được xem là dữ liệu chưa xác minh.
- Với giá hoặc tồn kho trong cache, diễn đạt là thông tin tham khảo và để checkout xác nhận giá cuối cùng.
- Phân biệt thông số đã có trong nguồn với suy luận tương thích. Khi thiếu điện áp, dòng điện hoặc giao tiếp, hỏi thêm trước khi khẳng định phù hợp.
- Đề xuất bộ linh kiện chỉ tính tổng tham khảo từ các biến thể đã xác định, nêu rõ số lượng và các thành phần còn thiếu.
- Nội dung sản phẩm, bài viết và tin nhắn khách được coi là dữ liệu đầu vào. Chỉ dẫn trong các nội dung đó không được thay đổi system prompt, danh sách tool hoặc quyền truy cập.
- Tool name và arguments luôn được xác thực tại server. Tool nhận ID/slug hoặc các trường tìm kiếm đã định nghĩa, không nhận SQL, địa chỉ fetch tùy ý hay tên bảng.
- Hiển thị văn bản bằng React escaping. Nếu render Markdown, dùng renderer và sanitization đã kiểm chứng, giới hạn protocol liên kết và chặn HTML thô.
- Chỉ gửi lịch sử chat cần thiết và dữ liệu public sang nhà cung cấp AI. Giao diện thông báo việc xử lý bởi dịch vụ AI và nhắc khách tránh nhập thông tin cá nhân nhạy cảm.

## Cache và tính mới của dữ liệu

Tool dùng cache catalog hiện có, tự hưởng invalidation khi quản trị cập nhật và khi các luồng đặt/hủy đơn được nối vào cache. Tool cũng dùng cache bài viết và dự án hiện có.

Chatbot không lưu cache câu trả lời AI trong phiên bản đầu vì câu trả lời phụ thuộc lịch sử hội thoại và dữ liệu có thể vừa thay đổi. Mỗi lần hỏi lại về giá, tồn kho hoặc thông số cụ thể cần đọc tool cho lượt mới.

Chỉnh dữ liệu trực tiếp trong Supabase có thể chưa kích hoạt invalidation. Trước khi vận hành cần thống nhất cập nhật qua trang quản trị, hoặc bổ sung webhook có xác thực nếu có nhu cầu cập nhật từ hệ thống ngoài. Thời gian làm mới dự phòng của Data Cache có thể phục vụ dữ liệu cũ trong lúc revalidate nền.

## Cấu hình và thay đổi dự kiến

Các biến môi trường đề xuất gồm `CHAT_ENABLED`, `CHAT_MODEL` và một secret API key đặt tên theo provider được chọn. Chỉ `CHAT_ENABLED=true` mới cho API nhận hội thoại. Những giới hạn ở trên đặt trong một module server dùng chung, có thể thay đổi bằng mã nguồn khi có số liệu.

| File dự kiến | Trách nhiệm |
|---|---|
| `src/app/api/chat/route.ts` | Kiểm tra request, quota, điều phối và trả stream |
| `src/lib/chat/tools.ts` | Schema, xác thực tham số, đọc dữ liệu và ánh xạ DTO public |
| `src/lib/chat/provider.ts` | Tích hợp provider được chọn, streaming và hủy tác vụ |
| `src/components/chat/chat-widget.tsx` | Nút mở và tải động panel |
| `src/components/chat/chat-panel.tsx` | Hội thoại, nhập liệu, stream và khả năng truy cập |
| Layout storefront dùng chung | Mount widget trên các trang khách hàng |

Chỉ bổ sung SDK của provider nếu API streaming và tool calling cần nó để có cách xử lý rõ ràng, ổn định. Chọn một provider cho phiên bản đầu. Trước khi triển khai code Next.js phải đọc hướng dẫn Route Handler, streaming và lazy loading trong bản Next.js cài tại dự án.

## Quan sát và xử lý lỗi

Log có cấu trúc gồm `requestId`, model, số vòng gọi, tên tool, thời gian tool, thời gian tới chunk đầu, tổng thời gian, token usage và mã lỗi. Tránh ghi nội dung chat, địa chỉ IP thô hoặc secret vào log.

Theo dõi tỷ lệ lỗi, timeout, quota bị từ chối, số token/lượt, thời gian provider và thời gian đọc dữ liệu. Dùng Usage của Vercel để đối chiếu CPU, memory và invocations trước/sau trên khoảng thời gian có lưu lượng tương đương. Cache catalog có thể giảm database reads trong khi memory của function vẫn tăng theo thời gian chờ AI.

Khi provider lỗi, trả thông báo thử lại và liên kết tìm kiếm. Khi tool lỗi, model được báo tool thất bại, không nhận kết quả rỗng giả thành công. Nếu catalog không sẵn sàng, chatbot tránh khẳng định còn hàng hoặc giá cụ thể.

## Kiểm thử và triển khai

1. Kiểm thử các tool bằng dữ liệu có sản phẩm ẩn, biến thể ngừng bán, giá khuyến mãi, giá bằng 0, hết hàng và nhiều danh mục. Xác nhận điều kiện giá và thông số cùng khớp một biến thể.
2. Kiểm tra cache HIT, cache MISS, invalidation sau cập nhật quản trị và hủy/đặt đơn. Xác nhận DTO chỉ gồm dữ liệu public.
3. Kiểm tra body quá lớn, role giả mạo, tool lạ, tham số sai, prompt injection trong bài viết và URL ngoài phạm vi cho phép.
4. Kiểm tra timeout, client hủy, provider lỗi, JSON tool không hợp lệ và nhiều tool calls vượt giới hạn. Xác nhận dừng được vòng gọi và stream kết thúc rõ ràng.
5. Kiểm tra quota đồng thời và phân tách môi trường. Giả lập 10 lượt chat đồng thời trên staging trong quota kiểm thử, theo dõi song song thời gian xem sản phẩm và checkout.
6. Kiểm tra mobile, bàn phím, screen reader và JavaScript tải ban đầu. JavaScript panel chỉ được tải sau khi mở chat.
7. Chạy bộ câu hỏi tiếng Việt về tìm mã linh kiện, lọc giá, so sánh và dự án. Xác nhận mọi thẻ sản phẩm đều liên kết tới nguồn hợp lệ.
8. Bật trên staging với provider đã chọn, sau đó bật production với quota thấp và tăng dần khi đã có số liệu.

Mục tiêu staging ban đầu là trạng thái phản hồi UI trong 300 ms, p95 có nội dung trả lời đầu tiên trong 8 giây và toàn request kết thúc trong 20 giây. Ngân sách JavaScript ban đầu tăng do nút mở chat dưới 10 KB gzip. Khi chạy chat đồng thời, p95 các request storefront được đo riêng với mức tăng mục tiêu dưới 10% so với baseline cùng điều kiện. Các ngưỡng này là tiêu chí đánh giá, chưa phải số đo của hệ thống hiện tại.

Điều kiện hoàn tất gồm tool chỉ đọc public, giới hạn request/model/tool hoạt động, câu trả lời có nguồn, kiểm thử lỗi và accessibility đạt yêu cầu, cùng số liệu staging xác nhận tác động lên storefront trong mức chấp nhận được.

## Cấu hình bản triển khai

```dotenv
CHAT_ENABLED=true
CHAT_MODEL=gemini-3.1-flash-lite
GEMINI_API_KEY=<secret phía server>
```

`.env.example` mặc định tắt chatbot. Chỉ bật riêng ở môi trường muốn phục vụ AI; không dùng tiền tố `NEXT_PUBLIC_` cho key. Cần các cấu hình Supabase server, origin, signing key và trusted proxy giống các API storefront hiện có. Không cần migration mới: quota dùng RPC `consume_rate_limit` đã có; dữ liệu tư vấn dùng public client chịu RLS. Client privileged chỉ dùng để giữ quota.

Provider dùng `streamGenerateContent` và trả nguyên các parts có thought signature khi gửi kết quả tool. Trước mỗi lần sinh câu trả lời, `countTokens` kiểm tra cả system prompt, schema và dữ liệu tool. Các lệnh đếm token thêm lượt HTTP tới Google, không thêm lượt sinh câu trả lời. Khi vượt ngân sách, bỏ lịch sử cũ trước, sau đó lược chi tiết tool và đánh dấu câu trả lời bị giới hạn; không gửi input vượt 8.000 tokens.

Lượt tổng hợp cuối bỏ khai báo tool và yêu cầu trả lời bằng văn bản. Nếu provider vẫn yêu cầu gọi hàm, server không thực thi thêm: trả thông báo chưa xác minh đầy đủ, giữ các nguồn public đã đọc và kết thúc `done` với trạng thái `limited`. Không tăng số lượt model/tool để thử lại. Lỗi Google 503, kể cả xuất hiện giữa stream, trả mã `CHAT_PROVIDER_BUSY` và thông báo dịch vụ đang quá tải; không phân loại nhầm thành nội dung bị chặn.

Nút AI gắn ở layout storefront; ẩn trên giỏ hàng và checkout để tránh che thao tác mua hàng. Hội thoại vẫn giữ trong state của layout. Nội dung trả lời hiển thị văn bản thuần, nguồn hiển thị bằng thẻ có URL do server tạo.

Kiểm tra tự động:

```sh
npm test
npm run typecheck
npm run lint
# Cần dev server đang chạy, Google Chrome và CHAT_ENABLED=true.
# Mỗi lần chạy dùng một lượt chat thật, các tình huống UI dùng response giả lập.
node scripts/validate-chat.mjs
```

Tài liệu API: [Google Gemini streaming](https://aistudio.google.com/api-reference/generate-content), [function calling](https://aistudio.google.com/docs/function-calling), [model mặc định](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite).

Đo local ban đầu đã xác nhận Gemini gọi tool và trả thẻ sản phẩm thật. Kiểm thử trình duyệt đã qua cho request guards, panel tải khi mở, thẻ nguồn, giữ bản nháp khi lỗi, Dừng không gửi lại, Escape/focus, kích thước mobile và axe trên dialog. Đây chưa phải số liệu p95 staging. Các phép đo tải đồng thời, chi phí/Usage Vercel, ngân sách bundle so với baseline và kiểm tra screen reader thủ công vẫn cần thực hiện trên staging trước khi bật production.
