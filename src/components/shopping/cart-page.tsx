"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import { cartSubtotal, selectionError } from "@/lib/shopping";
import { currency } from "@/lib/format";
import { CartLine } from "./cart-line";

export function CartPageClient() {
  const { cart, ready, selectItems, removeItems, beginCheckout } =
    useStorefront();
  const [confirm, setConfirm] = useState(false);
  const eligible = cart.filter(
    (item) =>
      item.product.stock !== 0 && item.product.availability !== "out-of-stock",
  );
  const selected = eligible.filter((item) => item.selected !== false);
  const check = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (check.current)
      check.current.indeterminate =
        selected.length > 0 && selected.length < eligible.length;
  }, [selected.length, eligible.length]);
  const error = selectionError(selected);
  return (
    <main id="main-content" className="shopping-page container">
      <nav className="shopping-breadcrumb" aria-label="Đường dẫn">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Giỏ hàng</span>
      </nav>
      <div className="shopping-page-heading">
        <div>
          <p className="eyebrow">LINH KIỆN CHO DỰ ÁN CỦA BẠN</p>
          <h1>
            Giỏ hàng của bạn <span>({cart.length})</span>
          </h1>
        </div>
        <Link href="/products" className="text-link">
          Tiếp tục mua sắm →
        </Link>
      </div>
      {!ready ? (
        <p role="status">Đang khôi phục giỏ hàng…</p>
      ) : cart.length ? (
        <div className="shopping-layout">
          <section
            className="shopping-card cart-table"
            aria-label="Sản phẩm trong giỏ"
          >
            <div className="cart-toolbar">
              <label>
                <input
                  type="checkbox"
                  ref={check}
                  checked={
                    eligible.length > 0 && selected.length === eligible.length
                  }
                  onChange={(event) =>
                    selectItems(
                      eligible.map((item) => item.product.id),
                      event.target.checked,
                    )
                  }
                />{" "}
                Chọn tất cả ({eligible.length})
              </label>
              <button
                className="shopping-text-button"
                disabled={!selected.length}
                type="button"
                onClick={() => setConfirm(true)}
              >
                Xóa đã chọn ({selected.length})
              </button>
            </div>
            <div className="cart-table-heading" aria-hidden="true">
              <span>Sản phẩm</span>
              <span>Đơn giá</span>
              <span>Số lượng</span>
              <span>Thành tiền</span>
            </div>
            {cart.map((item) => (
              <CartLine item={item} key={item.product.id} />
            ))}
          </section>
          <aside className="shopping-card shopping-summary">
            <h2>Tóm tắt giỏ hàng</h2>
            <p className="shopping-muted">
              Đã chọn {selected.length} / {cart.length} loại sản phẩm
            </p>
            <p className="shopping-total-row">
              Tiền hàng đã chọn{" "}
              <strong>{currency.format(cartSubtotal(selected))}</strong>
            </p>
            <p className="shopping-total-row shopping-grand-total">
              Tổng tạm tính{" "}
              <strong>{currency.format(cartSubtotal(selected))}</strong>
            </p>
            <p className="shopping-muted">
              Phí vận chuyển và mã giảm giá được tính khi thanh toán.
            </p>
            {error ? (
              <p className="shopping-warning" role="status">
                {error}
              </p>
            ) : null}
            <button
              className="button button--primary"
              type="button"
              disabled={Boolean(error)}
              onClick={beginCheckout}
            >
              Thanh toán ({selected.length} loại){" "}
              <Icon name="arrow-right" size={17} />
            </button>
            <p className="shopping-muted">
              <Icon name="shield-check" size={15} /> Sản phẩm chưa chọn vẫn được
              giữ trong giỏ.
            </p>
          </aside>
        </div>
      ) : (
        <div className="shopping-card shopping-empty">
          <Icon name="shopping-bag" size={40} />
          <h2>Giỏ hàng của bạn đang trống.</h2>
          <p>Khám phá linh kiện cho dự án tiếp theo của bạn.</p>
          <Link href="/products" className="button button--primary">
            Khám phá sản phẩm
          </Link>
        </div>
      )}
      {confirm ? (
        <CatalogDialog
          title="Xóa sản phẩm đã chọn?"
          onClose={() => setConfirm(false)}
        >
          <div className="shopping-panel-content">
            <p>Xóa {selected.length} loại sản phẩm khỏi giỏ hàng?</p>
            <div className="shopping-actions">
              <button
                type="button"
                className="button shopping-outline"
                onClick={() => setConfirm(false)}
              >
                Giữ lại
              </button>
              <button
                className="button button--primary"
                type="button"
                onClick={() => {
                  removeItems(selected.map((item) => item.product.id));
                  setConfirm(false);
                }}
              >
                Xóa đã chọn
              </button>
            </div>
          </div>
        </CatalogDialog>
      ) : null}
    </main>
  );
}
