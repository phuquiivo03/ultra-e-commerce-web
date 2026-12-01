"use client";
import { useState } from "react";
import { QuantitySelector } from "@/components/quantity-selector";
import { useStorefront } from "@/components/storefront-interactions";
import { quantityError, type CartItem } from "@/lib/pricing";

export function CartQuantity({
  item,
  allowRemove = false,
}: {
  item: CartItem;
  allowRemove?: boolean;
}) {
  const { product, quantity } = item;
  const { updateQuantity, removeItems } = useStorefront();
  const [edit, setEdit] = useState({ quantity, value: String(quantity) });
  return (
    <QuantitySelector
      label={`Số lượng ${product.name}`}
      value={Object.is(edit.quantity, quantity) ? edit.value : String(quantity)}
      minimum={allowRemove ? 0 : (product.minimumQuantity ?? 1)}
      maximum={product.stock}
      step={product.quantityStep ?? 1}
      error={quantityError(product, quantity)}
      onChange={(value) => {
        if (allowRemove && value === "0") {
          removeItems([product.id]);
          return;
        }
        const next = Number(value);
        setEdit({ quantity: next, value });
        updateQuantity(product.id, next);
      }}
    />
  );
}
