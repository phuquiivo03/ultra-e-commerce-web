import { Icon } from "@/components/ui/icon";
import type { CatalogFilters, FilterDefinition } from "@/data/catalog/types";
import { currency } from "@/lib/format";
import { toggleCatalogFilter } from "@/lib/catalog";

export function ActiveFilterChips({
  filters,
  definitions,
  query,
  onChange,
  onClearQuery,
  onClearAll,
}: {
  filters: CatalogFilters;
  definitions: FilterDefinition[];
  query: string;
  onChange: (filters: CatalogFilters) => void;
  onClearQuery: () => void;
  onClearAll: () => void;
}) {
  const chips: { id: string; label: string; remove: () => void }[] = [];
  if (query)
    chips.push({ id: "q", label: `Từ khóa: ${query}`, remove: onClearQuery });
  if (filters.inStock)
    chips.push({
      id: "stock",
      label: "Còn hàng",
      remove: () => onChange({ ...filters, inStock: false }),
    });
  if (filters.minPrice || filters.maxPrice)
    chips.push({
      id: "custom-price",
      label: `${filters.minPrice ? currency.format(Number(filters.minPrice)) : "0₫"} – ${filters.maxPrice ? currency.format(Number(filters.maxPrice)) : "không giới hạn"}`,
      remove: () => onChange({ ...filters, minPrice: "", maxPrice: "" }),
    });
  for (const definition of definitions)
    for (const option of definition.options) {
      if (filters.selected[definition.key]?.includes(option.value))
        chips.push({
          id: `${definition.key}-${option.value}`,
          label: option.label,
          remove: () =>
            onChange(
              toggleCatalogFilter(filters, definition.key, option.value),
            ),
        });
    }
  if (!chips.length) return null;
  return (
    <div
      className="catalog-active-filters"
      role="group"
      aria-label="Bộ lọc đang áp dụng"
    >
      {chips.map((chip) => (
        <button
          className="catalog-filter-chip"
          key={chip.id}
          onClick={chip.remove}
          type="button"
          aria-label={`Bỏ lọc ${chip.label}`}
        >
          {chip.label}
          <Icon name="close" size={13} />
        </button>
      ))}
      <button
        className="catalog-link-button"
        onClick={onClearAll}
        type="button"
      >
        Xóa tất cả bộ lọc
      </button>
    </div>
  );
}
