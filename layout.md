# Tham chiếu layout trang chủ

Nguồn tham khảo: [hshop.vn](https://hshop.vn/) (truy cập ngày 30/11/2026).

## Mục tiêu giao diện

Trang chủ là cửa hàng điện tử chuyên về linh kiện, thiết bị maker và robotics. Giao diện cần giúp người dùng tra cứu sản phẩm nhanh, lướt theo nhóm danh mục và nhận biết rõ các chính sách hỗ trợ mua hàng.

## Cấu trúc trang theo thứ tự

1. **Thanh tiện ích đầu trang** — tìm kiếm sản phẩm/bài viết, truy cập tài khoản, yêu thích, so sánh và liên hệ.
2. **Điều hướng chính** — nhóm Sản phẩm, Đề tài theo đồ án, thông tin cửa hàng/chính sách và menu danh mục nhiều cấp. Các nhóm nổi bật gồm Arduino, máy tính nhúng, STEM & Robotics, kit phát triển, cảm biến, module chức năng, RF, robot DIY, phụ kiện và dụng cụ.
3. **Thông điệp giới thiệu cửa hàng** — định vị cửa hàng về mạch lập trình, module, cảm biến, mạch điều khiển và linh kiện chế tạo robot.
4. **Dải lợi ích dịch vụ** — giao hàng nhanh, tư vấn chuyên nghiệp, sản phẩm chất lượng và thanh toán linh hoạt.
5. **Sản phẩm mới** — lưới sản phẩm có ảnh, tên dài theo thông số/model, giá và thao tác yêu thích/so sánh; đây là vùng nội dung mua sắm chính.
6. **Review sản phẩm** — bài viết/video hướng dẫn và đánh giá sản phẩm liên quan.
7. **Phản hồi khách hàng** — nhận xét ngắn kèm tên và vai trò/ngữ cảnh người mua.
8. **Đăng ký nhận tin** — ô nhập email và nút đăng ký.
9. **Footer nhiều cột** — chính sách, hỗ trợ mua hàng, tài khoản, liên kết điều hướng, mô tả thương hiệu và thông tin liên hệ.
10. **Tiện ích nhanh** — các lối tắt cho danh mục, giỏ hàng, yêu thích, so sánh và chat.

## Hướng áp dụng cho dự án

- Giữ rõ ba lối vào mua sắm: tìm kiếm, danh mục sản phẩm và sản phẩm nổi bật.
- Dùng nội dung sản phẩm giàu thông tin kỹ thuật nhưng chia dòng, giới hạn độ dài trên thẻ để lưới dễ quét.
- Đưa cam kết giao hàng, tư vấn và bảo hành lên gần đầu trang; lặp lại các liên kết chính sách ở footer.
- Bố cục desktop dùng container rộng, thanh danh mục bên cạnh vùng giới thiệu; lưới sản phẩm co từ bốn cột xuống hai và một cột trên màn hình nhỏ.
- Điều hướng dài chuyển thành dải cuộn ngang trên di động; header ưu tiên logo, tìm kiếm và giỏ hàng.
- Giữ giao diện tập trung vào sản phẩm; phần review, phản hồi và đăng ký nhận tin nằm sau các khối mua sắm.

## Style áp dụng

Áp dụng `style.md`: flat design trên nền trắng/xám, Be Vietnam Pro, foreground `#111827`, primary blue `#3B82F6`, emerald `#10B981`, amber `#F59E0B`; phân nhóm bằng color block và khoảng trắng, không dùng bóng đổ hoặc blur. Bo góc nhỏ, focus state có outline tương phản cao. Hệ màu, phân cấp nội dung và responsive layout của trang tham khảo được điều chỉnh theo bộ token này.
