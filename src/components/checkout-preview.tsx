"use client";
import Link from "next/link";
import { useStorefront } from "@/components/storefront-interactions";
import { currency } from "@/lib/format";
import { lineTotal, unitPrice } from "@/lib/pricing";
export function CheckoutPreview() {
  const { checkoutSelection } = useStorefront();
  return (
    <main className="checkout-preview container" id="main-content">
      <p className="eyebrow">MUA NGAY · BẢN MẪU FRONTEND</p>
      <h1>Kiểm tra lựa chọn của bạn</h1>
      <p>
        Lựa chọn mua ngay tạm thời, độc lập với giỏ hàng. Chưa tạo đơn hàng, thu
        thập địa chỉ hoặc thanh toán.
      </p>
      {checkoutSelection.length ? (
        <>
          <ul className="checkout-preview__list">
            {checkoutSelection.map(({ product, quantity }) => (
              <li key={product.id}>
                <div>
                  <strong>{product.name}</strong>
                  <small>SKU: {product.sku}</small>
                  <small>
                    Số lượng: {quantity} {product.sellingUnit ?? "cái"} · Đơn
                    giá: {currency.format(unitPrice(product, quantity))}
                  </small>
                </div>
                <strong>{currency.format(lineTotal(product, quantity))}</strong>
              </li>
            ))}
          </ul>
          <p>
            Tổng cộng:{" "}
            <strong>
              {currency.format(
                checkoutSelection.reduce(
                  (sum, item) => sum + lineTotal(item.product, item.quantity),
                  0,
                ),
              )}
            </strong>
          </p>
        </>
      ) : (
        <p>
          Chưa có lựa chọn mua ngay trong phiên này. Hãy chọn sản phẩm từ trang
          chi tiết.
        </p>
      )}
      <Link className="button button--primary" href="/products">
        Tiếp tục mua sắm
      </Link>
      <p>Lựa chọn tạm thời sẽ được xóa khi tải lại toàn bộ trang.</p>
    </main>
  );
}
