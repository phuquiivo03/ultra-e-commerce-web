"use client";

export default function AdminProductsError({ reset }: { reset: () => void }) {
  return <section className="admin-empty-state admin-empty-state--large"><strong>Không thể tải danh sách sản phẩm</strong><p>Kiểm tra kết nối dữ liệu rồi thử lại.</p><button type="button" className="admin-button" onClick={reset}>Thử lại</button></section>;
}
