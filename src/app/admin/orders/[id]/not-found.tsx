import Link from "next/link";
export default function MissingOrder() {
  return (
    <section className="admin-card oms-panel">
      <h1>Không tìm thấy đơn hàng</h1>
      <p>Đơn hàng không tồn tại hoặc bạn không có quyền truy cập.</p>
      <Link className="admin-button admin-button--quiet" href="/admin/orders">
        Về danh sách đơn hàng
      </Link>
    </section>
  );
}
