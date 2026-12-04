"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="account-orders-page">
      <div className="container orders-empty orders-error">
        <span>
          <Icon name="box" size={32} />
        </span>
        <h1>Chưa thể tải đơn hàng</h1>
        <p role="alert">
          Vui lòng kiểm tra kết nối và thử lại để xem đơn hàng của bạn.
        </p>
        <button
          type="button"
          className="button button--primary"
          onClick={reset}
        >
          Thử lại
          <Icon name="reset" size={16} />
        </button>
        <Link className="text-link" href="/account/profile">
          Về tài khoản
        </Link>
      </div>
    </main>
  );
}
