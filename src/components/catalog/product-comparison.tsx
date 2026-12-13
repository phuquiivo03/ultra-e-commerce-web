"use client";

import { Icon } from "@/components/ui/icon";
import type { CatalogProduct } from "@/data/catalog/types";
import { technicalColumns } from "@/data/catalog/mock-filter-config";
import { currency } from "@/lib/format";
import { ProductPrice } from "@/components/product-price";
import { specificationText } from "@/lib/catalog";
import { CatalogDialog } from "./catalog-dialog";

export function ProductComparisonBar({
  products,
  onRemove,
  onClear,
  onCompare,
}: {
  products: CatalogProduct[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompare: () => void;
}) {
  if (!products.length) return null;
  return (
    <section
      className="catalog-comparison-bar"
      aria-label="Sản phẩm đã chọn để so sánh"
    >
      <div className="catalog-comparison-bar__summary">
        <Icon name="compare" size={20} />
        <div>
          <strong>So sánh {products.length}/4</strong>
          <small>Chọn 2–4 sản phẩm cùng nhóm kỹ thuật.</small>
        </div>
      </div>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            <span>{product.name}</span>
            <button
              className="catalog-remove"
              aria-label={`Bỏ so sánh ${product.name}`}
              onClick={() => onRemove(product.id)}
              type="button"
            >
              <Icon name="close" size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div className="catalog-comparison-bar__actions">
        <button className="catalog-link-button" onClick={onClear} type="button">
          Xóa tất cả
        </button>
        <button
          className="button button--primary"
          disabled={products.length < 2}
          onClick={(event) => {
            event.currentTarget.focus();
            onCompare();
          }}
          type="button"
        >
          So sánh
          <Icon name="arrow-right" size={16} />
        </button>
      </div>
    </section>
  );
}

export function ProductComparisonDialog({
  products,
  onClose,
}: {
  products: CatalogProduct[];
  onClose: () => void;
}) {
  const group = products[0]?.comparisonGroup;
  if (!group) return null;
  const rows = [
    {
      key: "brand",
      label: "Thương hiệu",
      values: products.map((product) => product.brand),
    },
    {
      key: "sku",
      label: "SKU mẫu",
      values: products.map((product) => product.sku ?? "Chưa có dữ liệu"),
    },
    {
      key: "price",
      label: "Giá mẫu",
      values: products.map(
        (product) =>
          `${currency.format(product.price)}${product.priceMax && product.priceMax > product.price ? ` – ${currency.format(product.priceMax)}` : ""}`,
      ),
    },
    {
      key: "stock",
      label: "Trạng thái mẫu",
      values: products.map((product) =>
        product.availability === "out-of-stock"
          ? "Hết hàng"
          : (product.stock ?? 10) <= 5
            ? "Sắp hết hàng"
            : "Còn hàng",
      ),
    },
    ...technicalColumns[group].map((column) => ({
      ...column,
      values: products.map((product) =>
        specificationText(product.technicalSpecs[column.key]),
      ),
    })),
  ];
  return (
    <CatalogDialog
      title="So sánh sản phẩm"
      onClose={onClose}
      className="catalog-comparison-dialog"
    >
      <p className="catalog-dialog__note">
        Dữ liệu kỹ thuật và giá mẫu. Hàng nền nhạt đánh dấu thông tin khác nhau.
      </p>
      <div
        className="catalog-comparison-scroll"
        tabIndex={0}
        role="region"
        aria-label="Bảng so sánh thông số; cuộn ngang để xem đầy đủ"
      >
        <table className="catalog-comparison-table">
          <caption className="visually-hidden">
            So sánh {products.length} sản phẩm cùng nhóm kỹ thuật
          </caption>
          <thead>
            <tr>
              <th scope="col">Thông tin</th>
              {products.map((product) => (
                <th scope="col" key={product.id}>
                  {product.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                className={
                  row.key !== "sku" && new Set(row.values).size > 1
                    ? "is-different"
                    : undefined
                }
              >
                <th scope="row">{row.label}</th>
                {row.values.map((value, index) => (
                  <td key={products[index].id}>{row.key === "price" ? <ProductPrice product={products[index]} /> : value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CatalogDialog>
  );
}
