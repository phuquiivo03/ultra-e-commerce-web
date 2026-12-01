"use client";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shopping-page container" id="main-content">
      <h1>Chưa tải được trang thanh toán</h1>
      <p>
        Giỏ hàng được giữ trong trình duyệt. Thử tải lại trang hoặc trở lại giỏ
        hàng để chọn lại sản phẩm.
      </p>
      <button className="button button--primary" onClick={reset} type="button">
        Thử lại
      </button>{" "}
      <Link href="/cart">Trở lại giỏ hàng</Link>
    </main>
  );
}
