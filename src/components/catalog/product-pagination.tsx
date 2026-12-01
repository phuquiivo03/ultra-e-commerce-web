import { Icon } from "@/components/ui/icon";
import { PAGE_SIZE } from "@/data/catalog/mock-filter-config";

export function ProductPagination({
  page,
  pageSize = PAGE_SIZE,
  totalPages,
  total,
  onChange,
  href,
}: {
  page: number;
  pageSize?: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
  href: (page: number) => string;
}) {
  if (!total) return null;
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value > 0 && value <= totalPages)
    .sort((a, b) => a - b);
  return (
    <div className="catalog-pagination">
      <p>
        Hiển thị {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}{" "}
        / {total} sản phẩm
      </p>
      <nav aria-label="Phân trang sản phẩm">
        <button
          className="icon-button"
          aria-label="Trang trước"
          disabled={page === 1}
          onClick={() => onChange(page - 1)}
          type="button"
        >
          <Icon name="chevron-right" className="catalog-previous" size={17} />
        </button>
        {pages.map((value, index) => (
          <span key={value}>
            {index > 0 && value - pages[index - 1] > 1 ? (
              <span className="catalog-pagination__ellipsis">…</span>
            ) : null}
            <a
              href={href(value)}
              aria-label={`Trang ${value}`}
              aria-current={page === value ? "page" : undefined}
              onClick={(event) => {
                if (
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey
                ) {
                  event.preventDefault();
                  onChange(value);
                }
              }}
            >
              {value}
            </a>
          </span>
        ))}
        <button
          className="icon-button"
          aria-label="Trang sau"
          disabled={page === totalPages}
          onClick={() => onChange(page + 1)}
          type="button"
        >
          <Icon name="chevron-right" size={17} />
        </button>
      </nav>
    </div>
  );
}
