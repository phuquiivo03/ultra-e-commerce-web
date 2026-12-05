import "./orders.css";
import {
  OrderTableHead,
  OrderTableSkeletonRows,
} from "@/components/admin/orders/order-table";

export default function LoadingOrders() {
  return (
    <>
      <div className="admin-page-heading oms-list-heading" role="status">
        <div>
          <span className="admin-eyebrow">QUẢN TRỊ / ĐƠN HÀNG</span>
          <h1>Quản lý đơn hàng</h1>
          <p>Đang tải đơn hàng…</p>
        </div>
      </div>
      <div className="admin-stat-grid oms-stats" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="admin-stat" key={index}>
            <div className="oms-cell-stack">
              <span className="oms-skeleton" />
              <span className="oms-skeleton oms-skeleton--secondary" />
            </div>
          </div>
        ))}
      </div>
      <div
        className="admin-card oms-list"
        aria-busy="true"
        aria-label="Đang tải danh sách đơn hàng"
      >
        <div className="admin-toolbar" aria-hidden="true">
          <span className="oms-skeleton" />
        </div>
        <div className="oms-table-scroll">
          <table className="oms-table">
            <OrderTableHead />
            <tbody>
              <OrderTableSkeletonRows />
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
