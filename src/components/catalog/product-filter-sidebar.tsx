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

function PriceRangeFields({
  filters,
  onChange,
}: {
  filters: CatalogFilters;
  onChange: (filters: CatalogFilters) => void;
}) {
  const id = useId();
  const error = validatePriceRange(filters.minPrice, filters.maxPrice);
  function changePrice(key: "minPrice" | "maxPrice", value: string) {
    const selected = { ...filters.selected };
    delete selected.price;
    onChange({ ...filters, selected, [key]: value });
  }
  return (
    <div className="catalog-price-form">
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
            value={filters.minPrice}
            onChange={(event) => changePrice("minPrice", event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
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
            value={filters.maxPrice}
            onChange={(event) => changePrice("maxPrice", event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </label>
      </div>
      {error ? (
        <p className="catalog-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ProductFilterSidebar({
  filters,
  definitions,
  counts,
  onChange,
  onApply,
}: {
  filters: CatalogFilters;
  definitions: FilterDefinition[];
  counts: Record<string, Record<string, number>>;
  onChange: (filters: CatalogFilters) => void;
  onApply?: () => void;
}) {
  const id = useId();
  const error = validatePriceRange(filters.minPrice, filters.maxPrice);
  return (
    <aside className="catalog-filters" aria-labelledby={id}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!error) onApply?.();
        }}
      >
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
                <PriceRangeFields filters={filters} onChange={onChange} />
              ) : null}
            </FilterGroup>
          </div>
        ))}
        {onApply ? (
          <button
            className="button catalog-secondary-button catalog-filter-apply"
            disabled={Boolean(error)}
            type="submit"
          >
            Lọc
          </button>
        ) : null}
      </form>
    </aside>
  );
}
