"use client";

import { useState } from "react";
import type { CatalogProduct, CatalogVariant } from "@/data/catalog/types";
import { currency } from "@/lib/format";
import { CatalogDialog } from "./catalog-dialog";

export function ProductVariantDialog({
  product,
  onClose,
  onChoose,
}: {
  product: CatalogProduct;
  onClose: () => void;
  onChoose: (variant: CatalogVariant) => void;
}) {
  const variants = product.variants ?? [];
  const [selected, setSelected] = useState(
    variants.find((variant) => variant.stock > 0)?.id ?? "",
  );
  const active = variants.find((variant) => variant.id === selected);
  return (
    <CatalogDialog title="Chọn phiên bản" onClose={onClose}>
      <form
        className="catalog-variant-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (active && active.stock > 0) onChoose(active);
        }}
      >
        <h3>{product.name}</h3>
        <p>Chọn phiên bản trước khi nhập số lượng.</p>
        <fieldset>
          <legend className="visually-hidden">Phiên bản {product.name}</legend>
          {variants.map((variant) => (
            <label
              className={`catalog-variant${selected === variant.id ? " is-selected" : ""}`}
              key={variant.id}
            >
              <input
                type="radio"
                name="variant"
                value={variant.id}
                checked={selected === variant.id}
                disabled={variant.stock === 0}
                onChange={() => setSelected(variant.id)}
              />
              <span>
                <strong>{variant.label}</strong>
                <small>
                  {variant.stock ? "Còn hàng (mẫu)" : "Hết hàng (mẫu)"}
                </small>
              </span>
              <b>{currency.format(variant.price)}</b>
            </label>
          ))}
        </fieldset>
        <button
          className="button button--primary"
          disabled={!active || active.stock === 0}
          type="submit"
        >
          Tiếp tục chọn số lượng
        </button>
      </form>
    </CatalogDialog>
  );
}
