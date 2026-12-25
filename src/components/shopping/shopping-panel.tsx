"use client";
import { ProductPrice } from "@/components/product-price";
import Link from "next/link";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import {
  useStorefront,
  type ShoppingPanelState,
} from "@/components/storefront-interactions";
import { cartSubtotal, selectionError } from "@/lib/shopping";
import { currency } from "@/lib/format";
import { CartLine } from "./cart-line";
import { ShoppingProductRow } from "./shopping-product-row";
import { Icon } from "@/components/ui/icon";

export function ShoppingPanel({
  panel,
  onClose,
}: {
  panel: Exclude<NonNullable<ShoppingPanelState>, { type: "vouchers" }>;
  onClose: () => void;
}) {
  const { cart, favorites, toggleFavorite, beginCheckout } = useStorefront();
  const selected = cart.filter(
    (item) =>
      item.selected !== false &&
      item.product.stock !== 0 &&
      item.product.availability !== "out-of-stock",
  );
  const isCart = panel === "cart";
  const product = typeof panel === "object" ? panel.product : null;
  return (
    <CatalogDialog
      title={
        isCart
          ? `Giỏ hàng (${cart.length} loại sản phẩm)`
          : (product?.name ?? "Sản phẩm yêu thích")
      }
      onClose={onClose}
      className={isCart ? "cart-drawer" : "shopping-favorites"}
    >
      {isCart ? (
        <>
          <div className="cart-drawer__body">
            {cart.length ? (
              <>
                <p className="shopping-muted">
                  Chọn những linh kiện bạn muốn thanh toán.
                </p>
                {cart.map((item) => (
                  <CartLine compact item={item} key={item.product.id} />
                ))}
              </>
            ) : (
              <div className="shopping-empty">
                <Icon name="shopping-bag" size={36} />
                <h3>Giỏ hàng của bạn đang trống.</h3>
                <p>Khám phá linh kiện cho dự án tiếp theo của bạn.</p>
                <Link
                  href="/products"
                  className="button button--primary"
                  onClick={onClose}
                >
                  Khám phá sản phẩm
                </Link>
              </div>
            )}
          </div>
          {cart.length ? (
            <div className="cart-drawer__footer">
              <p className="shopping-total-row">
                <span>Tất cả sản phẩm</span>
                <strong>{currency.format(cartSubtotal(cart))}</strong>
              </p>
              <p className="shopping-total-row">
                <span>Đã chọn ({selected.length} loại)</span>
                <strong>{currency.format(cartSubtotal(selected))}</strong>
              </p>
              <p className="shopping-muted">
                Phí vận chuyển được tính khi thanh toán.
              </p>
              <button
                className="button button--light-blue"
                type="button"
                disabled={Boolean(selectionError(selected))}
                onClick={beginCheckout}
              >
                Thanh toán sản phẩm đã chọn{" "}
                <Icon name="arrow-right" size={16} />
              </button>
              <Link
                href="/cart"
                className="button shopping-outline"
                onClick={onClose}
              >
                Xem giỏ hàng
              </Link>
            </div>
          ) : null}
        </>
      ) : (
        <div className="shopping-panel-content">
          {product ? (
            <>
              <p>SKU: {product.sku}</p>
              <ProductPrice product={product} />
              <p>{product.specifications?.join(" · ")}</p>
              <Link
                className="button button--primary"
                href={product.detailHref ?? "/products"}
                onClick={onClose}
              >
                Xem chi tiết
              </Link>
            </>
          ) : favorites.length ? (
            <ul className="favorite-list">
              {favorites.map((item) => (
                <li key={item.id}>
                  <ShoppingProductRow
                    className="favorite-row"
                    product={item}
                    details={<ProductPrice product={item} />}
                    onProductClick={onClose}
                  >
                    <button
                      className="shopping-text-button"
                      type="button"
                      aria-label={`Bỏ ${item.name}`}
                      onClick={() => toggleFavorite(item)}
                    >
                      Bỏ lưu
                    </button>
                  </ShoppingProductRow>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              Chưa có sản phẩm yêu thích. Lưu linh kiện bằng nút trái tim trên
              sản phẩm.
            </p>
          )}
        </div>
      )}
    </CatalogDialog>
  );
}
