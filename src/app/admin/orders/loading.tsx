import "./orders.css";
export default function LoadingOrders() {
  return (
    <div
      className="admin-card oms-panel oms-loading"
      role="status"
      aria-busy="true"
    >
      <h1>Đang tải đơn hàng…</h1>
      <p>Vui lòng chờ trong giây lát.</p>
    </div>
  );
}
