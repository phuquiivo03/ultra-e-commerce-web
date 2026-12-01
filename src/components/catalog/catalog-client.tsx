"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { ProductCard } from "@/components/product-card";
import { ProductCardControls } from "@/components/product-card-controls";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import { getCategoryChildren } from "@/data/catalog/mock-categories";
import { technicalColumns } from "@/data/catalog/mock-filter-config";
import type { CatalogCategory, CatalogProduct } from "@/data/catalog/types";
import {
  countCatalogFilters,
  emptyCatalogFilters,
  getFacetCounts,
  productsInCategory,
  specificationText,
} from "@/lib/catalog";
import { ActiveFilterChips } from "./active-filter-chips";
import { MobileFilterDrawer } from "./mobile-filter-drawer";
import {
  ProductComparisonBar,
  ProductComparisonDialog,
} from "./product-comparison";
import { ProductFilterSidebar } from "./product-filter-sidebar";
import { ProductEmptyState } from "./product-list-states";
import { ProductPagination } from "./product-pagination";
import { ProductResultsToolbar } from "./product-results-toolbar";
import { ProductVariantDialog } from "./product-variant-dialog";
import { useCatalogState } from "./use-catalog-state";

function CatalogSearch({
  query,
  onSearch,
}: {
  query: string;
  onSearch: (query: string) => void;
}) {
  const [draft, setDraft] = useState(query);
  return (
    <form
      className="catalog-search"
      role="search"
      aria-label="Tìm trong danh mục"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft);
      }}
    >
      <Icon name="search" size={17} />
      <input
        aria-label="Tìm trong danh mục"
        placeholder="Tìm theo tên, SKU, vi điều khiển…"
        type="search"
        value={draft}
        maxLength={160}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="submit">Tìm</button>
    </form>
  );
}

function CatalogShoppingActions() {
  const { cart, favorites, openPanel } = useStorefront();
  const quantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className="catalog-shopping-actions">
      <button
        className="button catalog-secondary-button"
        onClick={() => openPanel("favorites")}
        type="button"
      >
        <Icon name="heart" size={16} />
        Yêu thích ({favorites.length})
      </button>
      <button
        className="button catalog-secondary-button"
        onClick={() => openPanel("cart")}
        type="button"
        aria-label={`Giỏ demo ${quantity} sản phẩm`}
      >
        <Icon name="shopping-bag" size={16} />
        Giỏ demo <b aria-live="polite">({quantity})</b>
      </button>
    </div>
  );
}

export function CatalogClient({
  category,
  products,
}: {
  category: CatalogCategory;
  products: CatalogProduct[];
}) {
  const {
    state,
    definitions,
    baseProducts,
    categoryProducts,
    pagination,
    update,
    href,
  } = useCatalogState(category, products);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [compared, setCompared] = useState<CatalogProduct[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<CatalogProduct | null>(
    null,
  );
  const resultsRef = useRef<HTMLElement>(null);
  const { requestAddToCart } = useStorefront();
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const children = getCategoryChildren(category.id);
  const counts = useMemo(
    () =>
      getFacetCounts(categoryProducts, state.filters, definitions, state.query),
    [categoryProducts, state.filters, definitions, state.query],
  );

  function toggleComparison(product: CatalogProduct) {
    setCompared((current) => {
      if (current.some((item) => item.id === product.id))
        return current.filter((item) => item.id !== product.id);
      if (
        current.length >= 4 ||
        (current[0] && current[0].comparisonGroup !== product.comparisonGroup)
      )
        return current;
      return [...current, product];
    });
  }

  function changePage(page: number) {
    update({ page });
    resultsRef.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  const clearFilters = () =>
    update({ filters: emptyCatalogFilters(), query: "" });
  return (
    <>
      {children.length ? (
        <nav
          className="catalog-subcategories"
          aria-label={`Danh mục con của ${category.name}`}
        >
          <button
            type="button"
            aria-pressed={!state.subcategory}
            onClick={() => update({ subcategory: "" })}
          >
            <Icon name="grid" size={20} />
            <span>
              <strong>
                Tất cả{" "}
                {category.name === "Tất cả linh kiện"
                  ? "sản phẩm"
                  : category.name}
              </strong>
              <small>{baseProducts.length} sản phẩm</small>
            </span>
          </button>
          {children.map((child) => (
            <button
              type="button"
              key={child.id}
              aria-pressed={state.subcategory === child.id}
              onClick={() => update({ subcategory: child.id })}
            >
              <Icon name={child.icon} size={20} />
              <span>
                <strong>{child.name}</strong>
                <small>
                  {productsInCategory(baseProducts, child.id).length} sản phẩm
                </small>
              </span>
            </button>
          ))}
        </nav>
      ) : null}
      <div className="catalog-demo-row">
        <p>Dữ liệu mẫu · Giá và tồn kho dùng để minh họa trải nghiệm.</p>
        <CatalogShoppingActions />
      </div>
      <div className="catalog-layout">
        <div className="catalog-desktop-filters">
          <ProductFilterSidebar
            filters={state.filters}
            definitions={definitions}
            counts={counts}
            onChange={(filters) => update({ filters })}
          />
        </div>
        <section
          className="catalog-results"
          id="catalog-results"
          ref={resultsRef}
          aria-label="Danh sách sản phẩm"
        >
          <ProductResultsToolbar
            title={category.name}
            total={pagination.total}
            sort={state.sort}
            view={state.view}
            filterCount={countCatalogFilters(state.filters)}
            onSort={(sort) => update({ sort })}
            onView={(view) => update({ view, page: state.page })}
            onOpenFilters={() => setDrawerOpen(true)}
          />
          <CatalogSearch
            key={state.query}
            query={state.query}
            onSearch={(query) => update({ query })}
          />
          <ActiveFilterChips
            filters={state.filters}
            definitions={definitions}
            query={state.query}
            onChange={(filters) => update({ filters })}
            onClearQuery={() => update({ query: "" })}
            onClearAll={clearFilters}
          />
          {pagination.products.length ? (
            <div
              className={
                state.view === "grid"
                  ? "catalog-product-grid"
                  : "catalog-product-list"
              }
            >
              {pagination.products.map((product) => {
                const selected = compared.some(
                  (item) => item.id === product.id,
                );
                const incompatible = Boolean(
                  compared[0] &&
                  compared[0].comparisonGroup !== product.comparisonGroup,
                );
                const disabled =
                  !selected && (compared.length >= 4 || incompatible);
                return (
                  <div
                    className="catalog-product-item"
                    data-product-id={product.id}
                    key={product.id}
                  >
                    <ProductCard
                      product={product}
                      layout={state.view}
                      technicalDetails={
                        state.view === "list" ? (
                          <dl className="catalog-technical-columns">
                            {technicalColumns[product.comparisonGroup]
                              .slice(0, 4)
                              .map((column) => (
                                <div key={column.key}>
                                  <dt>{column.label}</dt>
                                  <dd>
                                    {specificationText(
                                      product.technicalSpecs[column.key],
                                    )}
                                  </dd>
                                </div>
                              ))}
                          </dl>
                        ) : undefined
                      }
                      actions={
                        <div className="catalog-product-actions">
                          <ProductCardControls
                            product={product}
                            purchaseLabel={
                              product.variants?.length
                                ? "Chọn phiên bản"
                                : undefined
                            }
                            onPurchase={
                              product.variants?.length
                                ? () => setVariantProduct(product)
                                : undefined
                            }
                            secondaryAction={
                              <button
                                className="icon-button"
                                aria-label={`${selected ? "Bỏ so sánh" : "So sánh"} ${product.name}`}
                                aria-pressed={selected}
                                disabled={true}
                                // disabled={disabled}
                                title={
                                  incompatible
                                    ? "Chọn sản phẩm cùng nhóm kỹ thuật để so sánh"
                                    : !selected && compared.length >= 4
                                      ? "Tối đa 4 sản phẩm"
                                      : "So sánh sản phẩm"
                                }
                                onClick={() => toggleComparison(product)}
                                type="button"
                              >
                                <Icon name="compare" size={17} />
                              </button>
                            }
                          />
                        </div>
                      }
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <ProductEmptyState
              onClear={clearFilters}
              onShowAll={() =>
                update({
                  filters: emptyCatalogFilters(),
                  query: "",
                  subcategory: "",
                })
              }
            />
          )}
          <ProductPagination
            {...pagination}
            onChange={changePage}
            href={(page) => href({ page })}
          />
        </section>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        Đã chọn {compared.length} sản phẩm để so sánh.
      </p>
      <ProductComparisonBar
        products={compared}
        onRemove={(id) =>
          setCompared((current) =>
            current.filter((product) => product.id !== id),
          )
        }
        onClear={() => setCompared([])}
        onCompare={() => setComparisonOpen(true)}
      />
      {comparisonOpen ? (
        <ProductComparisonDialog
          products={compared}
          onClose={() => setComparisonOpen(false)}
        />
      ) : null}
      {drawerOpen ? (
        <MobileFilterDrawer
          filters={state.filters}
          definitions={definitions}
          products={categoryProducts}
          query={state.query}
          onClose={closeDrawer}
          onApply={(filters) => update({ filters })}
        />
      ) : null}
      {variantProduct ? (
        <ProductVariantDialog
          product={variantProduct}
          onClose={() => setVariantProduct(null)}
          onChoose={(variant) => {
            requestAddToCart({
              ...variantProduct,
              id: `${variantProduct.id}-${variant.id}`,
              name: `${variantProduct.name} — ${variant.label}`,
              price: variant.price,
              priceMax: undefined,
              originalPrice: undefined,
              stock: variant.stock,
              specifications: [
                variant.label,
                ...(variantProduct.specifications ?? []).slice(0, 2),
              ],
            });
            setVariantProduct(null);
          }}
        />
      ) : null}
    </>
  );
}
