"use client";

import { useId } from "react";
import { Icon } from "@/components/ui/icon";

export function QuantitySelector({
  value,
  onChange,
  minimum = 1,
  maximum,
  step = 1,
  error = "",
  label = "Số lượng",
  name = "quantity",
}: {
  value: string;
  onChange: (value: string) => void;
  minimum?: number;
  maximum?: number;
  step?: number;
  error?: string;
  label?: string;
  name?: string;
}) {
  const id = useId();
  const quantity = Number(value);
  const numeric = value !== "" && Number.isSafeInteger(quantity);
  return (
    <div className="quantity-control">
      <label className="cart-quantity__label" htmlFor={id}>
        {label}
      </label>
      <div className="cart-quantity__selector">
        <button
          type="button"
          className="icon-button"
          aria-label={`Giảm ${label.toLocaleLowerCase("vi")}`}
          disabled={!numeric || quantity - step < minimum}
          onClick={() => onChange(String(quantity - step))}
        >
          <Icon name="minus" size={16} />
        </button>
        <input
          id={id}
          name={name}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-invalid={Boolean(error)}
          type="number"
          inputMode="numeric"
          min={minimum}
          max={maximum}
          step={step}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        />
        <button
          type="button"
          className="icon-button"
          aria-label={`Tăng ${label.toLocaleLowerCase("vi")}`}
          disabled={
            !numeric || (maximum !== undefined && quantity + step > maximum)
          }
          onClick={() => onChange(String(quantity + step))}
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="quantity-control__error" role="status">
          {error}
        </p>
      ) : null}
    </div>
  );
}
