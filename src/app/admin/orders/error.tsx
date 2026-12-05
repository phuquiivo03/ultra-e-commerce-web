"use client";
export default function OrderError({ retry }: { retry: () => void }) {
  return (
    <div className="admin-card oms-panel" role="alert">
      <h1>Không thể tải đơn hàng</h1>
      <p>Vui lòng kiểm tra kết nối và quyền truy cập, sau đó thử lại.</p>
      <button type="button" className="admin-button" onClick={retry}>
        Thử lại
      </button>
    </div>
  );
}
