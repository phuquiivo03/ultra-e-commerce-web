import { Icon } from "@/components/ui/icon";
import { sortOptions } from "@/data/catalog/mock-filter-config";
import type { CatalogSort } from "@/data/catalog/types";
import { useId } from "react";

export function ProductResultsToolbar({
  title,
  total,
  sort,
  view,
  filterCount,
  onSort,
  onView,
  onOpenFilters,
}: {
  title: string;
  total: number;
  sort: CatalogSort;
  view: "grid" | "list";
  filterCount: number;
  onSort: (sort: CatalogSort) => void;
  onView: (view: "grid" | "list") => void;
  onOpenFilters: () => void;
}) {
  const id = useId();
  return (
    <div className="catalog-toolbar">
      <div className="catalog-toolbar__title">
        <h2>Sản phẩm {title === "Tất cả linh kiện" ? "điện tử" : title}</h2>
        <p role="status" aria-live="polite">
          <strong>{total}</strong> sản phẩm phù hợp
        </p>
      </div>
      <button
        className="button catalog-secondary-button catalog-open-filters"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus();
          onOpenFilters();
        }}
        type="button"
      >
        <Icon name="sliders" size={16} />
        Bộ lọc{filterCount ? <b>{filterCount}</b> : null}
      </button>
      <label className="catalog-sort" htmlFor={id}>
        <span>Sắp xếp</span>
        <select
          id={id}
          value={sort}
          onChange={(event) => onSort(event.target.value as CatalogSort)}
        >
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <div
        className="catalog-view-toggle"
        role="group"
        aria-label="Cách hiển thị sản phẩm"
      >
        <button
          className="icon-button"
          aria-label="Dạng lưới"
          aria-pressed={view === "grid"}
          onClick={() => onView("grid")}
          type="button"
        >
          <Icon name="grid" size={17} />
        </button>
        <button
          className="icon-button"
          aria-label="Dạng danh sách"
          aria-pressed={view === "list"}
          onClick={() => onView("list")}
          type="button"
        >
          <Icon name="list" size={19} />
        </button>
      </div>
    </div>
  );
}
