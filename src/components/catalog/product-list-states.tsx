import { Icon } from "@/components/ui/icon";

export function ProductEmptyState({
  onClear,
  onShowAll,
}: {
  onClear: () => void;
  onShowAll: () => void;
}) {
  return (
    <div className="catalog-empty">
      <Icon name="search" size={32} />
      <h3>Không tìm thấy sản phẩm phù hợp.</h3>
      <p>Thử bớt một vài điều kiện lọc hoặc chọn lại danh mục con.</p>
      <div>
        <button
          className="button button--primary"
          onClick={onClear}
          type="button"
        >
          Xóa bộ lọc
        </button>
        <button
          className="button catalog-secondary-button"
          onClick={onShowAll}
          type="button"
        >
          Tất cả sản phẩm trong danh mục
        </button>
      </div>
    </div>
  );
}

export function ProductListErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="catalog-empty" role="alert">
      <Icon name="reset" size={30} />
      <h3>Chưa thể hiển thị sản phẩm.</h3>
      <p>Vui lòng thử tải lại danh sách.</p>
      <button
        className="button button--primary"
        onClick={onRetry}
        type="button"
      >
        Thử lại
      </button>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div role="status" aria-label="Đang tải danh sách sản phẩm">
      <span className="visually-hidden">Đang tải sản phẩm…</span>
      <div className="catalog-product-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="catalog-skeleton product-card" key={index}>
            <div className="catalog-skeleton__image" />
            <div className="catalog-skeleton__body">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
