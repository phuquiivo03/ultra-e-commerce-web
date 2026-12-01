"use client";
import { useState } from "react";
import type { CatalogProduct } from "@/data/catalog/types";
import { CatalogDialog } from "./catalog-dialog";
import { ProductIllustration } from "@/components/product-illustration";
import { QuantitySelector } from "@/components/quantity-selector";
import { useStorefront } from "@/components/storefront-interactions";
import { getProductDetail } from "@/data/product-detail/fixtures";
import { purchaseProduct } from "@/lib/product-detail";
import { lineTotal, quantityError, unitPrice } from "@/lib/pricing";
import { currency } from "@/lib/format";

export function ProductVariantDialog({
  product,
  onClose,
}: {
  product: CatalogProduct;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState("");
  const detail = getProductDetail(product.slug)!;
  const [quantity, setQuantity] = useState(String(detail.minimumQuantity ?? 1));
  const { cart, addItems } = useStorefront();
  const variant = detail.variants?.find((item) => item.id === selected);
  const current = purchaseProduct(detail, variant);
  const existing =
    cart.find((item) => item.product.id === current.id)?.quantity ?? 0;
  const error = variant
    ? quantityError(current, Number(quantity), existing)
    : "Chọn một phiên bản để xem giá và tồn kho.";
  return (
    <CatalogDialog
      title="Chọn phiên bản"
      onClose={onClose}
      className="quick-variant-dialog"
    >
      <form
        className="quick-variant"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            !error &&
            addItems([{ product: current, quantity: Number(quantity) }])
          )
            onClose();
        }}
      >
        <div className="quick-variant__intro">
          <ProductIllustration
            art={current.art}
            image={current.image}
            label={product.name}
            placeholder={!current.image}
          />
          <div>
            <h3>{product.name}</h3>
            <p>SKU: {variant ? current.sku : "Chọn phiên bản"}</p>
            <strong className="product-card__price">
              {currency.format(unitPrice(current, Number(quantity)))}
            </strong>
            <p>
              {variant
                ? `Còn ${current.stock} ${current.sellingUnit ?? "cái"} (mẫu)`
                : "Giá thay đổi theo phiên bản"}
            </p>
          </div>
        </div>
        <fieldset className="quick-variant__options">
          <legend>Phiên bản sản phẩm</legend>
          {detail.variants?.map((item) => (
            <label
              key={item.id}
              className={selected === item.id ? "is-selected" : ""}
            >
              <input
                type="radio"
                name="variant"
                value={item.id}
                checked={selected === item.id}
                disabled={!item.stock}
                onChange={() => {
                  setSelected(item.id);
                  const next = purchaseProduct(detail, item);
                  setQuantity(String(next.minimumQuantity ?? 1));
                }}
              />
              <span>
                {item.label}
                {!item.stock ? " · Hết hàng" : ""}
              </span>
            </label>
          ))}
        </fieldset>
        {variant ? (
          <QuantitySelector
            value={quantity}
            onChange={setQuantity}
            minimum={current.minimumQuantity}
            maximum={Math.max(0, (current.stock ?? 0) - existing)}
            step={current.quantityStep}
            error={error}
          />
        ) : (
          <p className="shopping-muted" role="status">
            {error}
          </p>
        )}
        {existing ? (
          <p className="shopping-muted">
            Đã có {existing} trong giỏ. Số lượng này sẽ được cộng thêm.
          </p>
        ) : null}
        <p className="shopping-total-row">
          Tạm tính{" "}
          <strong aria-live="polite">
            {currency.format(!error ? lineTotal(current, Number(quantity)) : 0)}
          </strong>
        </p>
        <button
          className="button button--primary"
          type="submit"
          disabled={Boolean(error)}
        >
          Thêm vào giỏ hàng
        </button>
      </form>
    </CatalogDialog>
  );
}
