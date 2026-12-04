export default function Loading() {
  return (
    <main id="main-content" className="account-orders-page" aria-busy="true">
      <div className="container orders-loading" role="status">
        <p className="eyebrow">GÓC CỦA BẠN</p>
        <h1>Đơn hàng của tôi.</h1>
        <p>Đang tải đơn hàng của bạn…</p>
        <div className="orders-loading__stats" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="orders-loading__card" aria-hidden="true" />
        <div className="orders-loading__card" aria-hidden="true" />
      </div>
    </main>
  );
}
