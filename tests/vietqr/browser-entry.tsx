import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BankTransferPayment } from "@/components/shopping/bank-transfer-payment";
import type { OrderSummary } from "@/lib/checkout-client";
function PaymentHarness() {
  const [order, setOrder] = useState<OrderSummary | null>(null);
  useEffect(() => {
    fetch("/test/order")
      .then((response) => response.json())
      .then(setOrder);
  }, []);
  return (
    <main className="container shopping-page">
      <h1>Thanh toán đơn hàng kiểm thử</h1>
      <p>
        Chỉ dùng dữ liệu cách ly từ ví dụ công khai của VietQR. Không chuyển
        tiền.
      </p>
      <div id="test-notice" role="status" />
      {order ? (
        <BankTransferPayment
          order={order}
          proof="secure-proof-fixture"
          full
          onUpdate={setOrder}
        />
      ) : (
        <p>Đang tải…</p>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<PaymentHarness />);
