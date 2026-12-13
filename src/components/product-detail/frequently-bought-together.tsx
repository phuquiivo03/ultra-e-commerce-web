"use client";
import { useState } from "react";
import { ProductIllustration } from "@/components/product-illustration";
import { QuantitySelector } from "@/components/quantity-selector";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import type { Product } from "@/data/storefront";
import { currency } from "@/lib/format";
import { lineTotal, quantityError } from "@/lib/pricing";
import { ProductPrice } from "@/components/product-price";

export function FrequentlyBoughtTogether({
  main,
  accessories,
  mainQuantity,
  onMainQuantity,
  ready,
}: {
  main: Product;
  accessories: Product[];
  mainQuantity: string;
  onMainQuantity: (value: string) => void;
  ready: boolean;
}) {
  const { cart, addItems } = useStorefront();
  const items = [main, ...accessories];
  const [selected, setSelected] = useState<string[]>([
    main.id,
    ...accessories
      .filter((product) => product.stock !== 0)
      .map((product) => product.id),
  ]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const quantity = (product: Product) =>
    product.id === main.id
      ? mainQuantity
      : (quantities[product.id] ?? String(product.minimumQuantity ?? 1));
  const chosen = items.filter((product) => selected.includes(product.id));
  const errors = chosen
    .map((product) =>
      quantityError(
        product,
        Number(quantity(product)),
        cart.find((line) => line.product.id === product.id)?.quantity ?? 0,
      ),
    )
    .filter(Boolean);
  const total = chosen.reduce(
    (sum, product) => sum + lineTotal(product, Number(quantity(product)) || 0),
    0,
  );
  return (
    <section className="pdp-bundle" aria-labelledby="bundle-title">
      <div className="pdp-heading-row">
        <div>
          <p className="eyebrow pdp-muted">CHUẨN BỊ CHO DỰ ÁN</p>
          <h2 id="bundle-title">Linh kiện thường dùng cùng</h2>
        </div>
        <span className="pdp-muted">
          Gợi ý minh họa có cấu hình rõ ràng · không giảm giá combo
        </span>
      </div>
      <div className="pdp-bundle__layout">
        <div className="pdp-bundle__items">
          {items.map((product, index) => (
            <article className="pdp-bundle__item" key={product.id}>
              <label className="pdp-bundle__choice">
                <input
                  type="checkbox"
                  checked={selected.includes(product.id)}
                  disabled={product.stock === 0 || (index === 0 && !ready)}
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, product.id]
                        : current.filter((id) => id !== product.id),
                    )
                  }
                />
                <span>
                  {index === 0 ? "Sản phẩm đang xem" : "Phụ kiện tùy chọn"}
                </span>
              </label>
              <ProductIllustration
                image={product.image}
                art={product.art}
                label={product.name}
                placeholder={!product.image}
                compact
              />
              <h3>{product.name}</h3>
              <small>{product.variantLabel ?? "Phiên bản tiêu chuẩn"}</small>
              <ProductPrice product={product} quantity={Number(quantity(product))} />
              <small>/ {product.sellingUnit ?? "cái"}</small>
              <QuantitySelector
                label={`Số lượng ${index === 0 ? "sản phẩm chính" : `phụ kiện ${index}`}`}
                name={`bundle-${index}`}
                value={quantity(product)}
                onChange={(value) =>
                  index === 0
                    ? onMainQuantity(value)
                    : setQuantities((current) => ({
                        ...current,
                        [product.id]: value,
                      }))
                }
                minimum={product.minimumQuantity}
                step={product.quantityStep}
                maximum={product.stock}
              />
            </article>
          ))}
        </div>
        <div className="pdp-bundle__summary">
          <p>
            {selected.includes(main.id)
              ? "Đã bao gồm sản phẩm đang xem"
              : "Không bao gồm sản phẩm đang xem"}
          </p>
          <small>{chosen.length} mặt hàng được chọn</small>
          <strong aria-live="polite">
            {Number.isFinite(total) ? currency.format(total) : "—"}
          </strong>
          <button
            type="button"
            className="button button--primary"
            disabled={
              !chosen.length ||
              Boolean(errors.length) ||
              (selected.includes(main.id) && !ready)
            }
            onClick={() =>
              addItems(
                chosen.map((product) => ({
                  product,
                  quantity: Number(quantity(product)),
                })),
              )
            }
          >
            <Icon name="shopping-bag" size={17} /> Thêm tất cả vào giỏ
          </button>
          {errors.length ? (
            <p className="pdp-muted" role="status">
              {errors[0]}
            </p>
          ) : null}
          <p className="pdp-muted">
            Linh kiện dùng để tích hợp trong dự án; không có nghĩa là cắm trực
            tiếp với nhau. Kiểm tra điện áp và cách đấu nối.
          </p>
        </div>
      </div>
    </section>
  );
}
