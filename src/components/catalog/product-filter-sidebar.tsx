"use client";

import { useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import type { CatalogFilters, FilterDefinition } from "@/data/catalog/types";
import {
  countCatalogFilters,
  emptyCatalogFilters,
  toggleCatalogFilter,
  validatePriceRange,
} from "@/lib/catalog";

function FilterGroup({
  definition,
  selected,
  counts,
  onToggle,
  children,
}: {
  definition: FilterDefinition;
  selected: string[];
  counts: Record<string, number>;
  onToggle: (value: string) => void;
  children?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const options = expanded
    ? definition.options
    : definition.options.filter(
        (option, index) => index < 5 || selected.includes(option.value),
      );
  return (
    <details className="catalog-filter-group" open>
      <summary>
        {definition.label}
        <Icon name="chevron-down" size={15} />
      </summary>
      <fieldset>
        <legend className="visually-hidden">{definition.label}</legend>
        {options.map((option) => (
          <label className="catalog-filter-option" key={option.value}>
            <input
              type="checkbox"
              checked={selected.includes(option.value)}
              disabled={
                counts[option.value] === 0 && !selected.includes(option.value)
              }
              onChange={() => onToggle(option.value)}
            />
            <span>{option.label}</span>
            <small>{counts[option.value] ?? 0}</small>
          </label>
        ))}
      </fieldset>
      {definition.options.length > 5 ? (
        <button
          className="catalog-link-button"
          onClick={() => setExpanded((value) => !value)}
          type="button"
        >
          {expanded ? "Thu gọn" : `Xem thêm (${definition.options.length - 5})`}
        </button>
      ) : null}
      {children}
    </details>
  );
}

function PriceRangeForm({
  filters,
  onChange,
  draftMode,
}: {
  filters: CatalogFilters;
  onChange: (filters: CatalogFilters) => void;
  draftMode: boolean;
}) {
  const id = useId();
  const [min, setMin] = useState(filters.minPrice);
  const [max, setMax] = useState(filters.maxPrice);
  const [submitted, setSubmitted] = useState(false);
  const minValue = draftMode ? filters.minPrice : min;
  const maxValue = draftMode ? filters.maxPrice : max;
  const error = validatePriceRange(minValue, maxValue);
  function changePrice(key: "minPrice" | "maxPrice", value: string) {
    if (draftMode) {
      const selected = { ...filters.selected };
      delete selected.price;
      onChange({ ...filters, selected, [key]: value });
    } else if (key === "minPrice") setMin(value);
    else setMax(value);
  }
  return (
    <form
      className="catalog-price-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (error) return;
        const selected = { ...filters.selected };
        delete selected.price;
        onChange({
          ...filters,
          selected,
          minPrice: minValue,
          maxPrice: maxValue,
        });
      }}
    >
      <div className="catalog-price-inputs">
        <label htmlFor={`${id}-min`}>
          Từ (₫)
          <input
            id={`${id}-min`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            placeholder="0"
            value={minValue}
            onChange={(event) => changePrice("minPrice", event.target.value)}
            aria-describedby={
              error && (submitted || draftMode) ? `${id}-error` : undefined
            }
          />
        </label>
        <span aria-hidden="true">–</span>
        <label htmlFor={`${id}-max`}>
          Đến (₫)
          <input
            id={`${id}-max`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            placeholder="Không giới hạn"
            value={maxValue}
            onChange={(event) => changePrice("maxPrice", event.target.value)}
            aria-describedby={
              error && (submitted || draftMode) ? `${id}-error` : undefined
            }
          />
        </label>
      </div>
      {error && (submitted || draftMode) ? (
        <p className="catalog-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
      {!draftMode ? (
        <button className="catalog-price-apply" type="submit">
          Áp dụng khoảng giá
        </button>
      ) : null}
    </form>
  );
}

export function ProductFilterSidebar({
  filters,
  definitions,
  counts,
  onChange,
  draftMode = false,
}: {
  filters: CatalogFilters;
  definitions: FilterDefinition[];
  counts: Record<string, Record<string, number>>;
  onChange: (filters: CatalogFilters) => void;
  draftMode?: boolean;
}) {
  const id = useId();
  return (
    <aside className="catalog-filters" aria-labelledby={id}>
      <div className="catalog-filters__heading">
        <h2 id={id}>
          <Icon name="sliders" size={17} />
          Bộ lọc sản phẩm
        </h2>
        <button
          className="catalog-link-button"
          disabled={!countCatalogFilters(filters)}
          onClick={() => onChange(emptyCatalogFilters())}
          type="button"
        >
          Xóa tất cả
        </button>
      </div>
      <label className="catalog-filter-option catalog-stock-filter">
        <input
          type="checkbox"
          checked={filters.inStock}
          onChange={(event) =>
            onChange({ ...filters, inStock: event.target.checked })
          }
        />
        <span>Chỉ hiển thị sản phẩm còn hàng</span>
      </label>
      {definitions.map((definition) => (
        <div key={definition.key}>
          <FilterGroup
            definition={definition}
            selected={filters.selected[definition.key] ?? []}
            counts={counts[definition.key] ?? {}}
            onToggle={(value) =>
              onChange(toggleCatalogFilter(filters, definition.key, value))
            }
          >
            {definition.key === "price" ? (
              <PriceRangeForm
                key={
                  draftMode
                    ? "draft"
                    : `${filters.minPrice}:${filters.maxPrice}`
                }
                filters={filters}
                onChange={onChange}
                draftMode={draftMode}
              />
            ) : null}
          </FilterGroup>
        </div>
      ))}
    </aside>
  );
}
