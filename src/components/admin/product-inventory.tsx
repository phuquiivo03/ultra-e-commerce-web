"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/ui/icon";
import { adminQueryKeys } from "@/lib/admin/query-keys";
import { isStockQuantity, maxInventoryChanges } from "@/lib/admin/inventory";
import type { AdminVariant } from "@/lib/admin/types";

type Draft = { expectedStock: number; value: string };
type InventoryPage = {
  products: { id: string; name: string; image: string | null; variants: Pick<AdminVariant, "id" | "name" | "mpn" | "stock" | "is_active">[] }[];
  total: number;
  pageSize: number;
};

export function ProductInventory({ productsHref }: { productsHref: string }) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ q: "", page: 1, sort: "name" });
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const inventory = useQuery({
    queryKey: adminQueryKeys.products.list({ ...filters, tab: "inventory" }),
    queryFn: async ({ signal }): Promise<InventoryPage> => {
      const response = await fetch("/api/admin/products", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "list-inventory", filters }), signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể tải tồn kho.");
      return data;
    },
  });
  const changes = Object.entries(drafts).map(([id, draft]) => ({
    id, expected_stock: draft.expectedStock,
    stock: /^\d+$/.test(draft.value) ? Number(draft.value) : NaN,
  }));
  const hasChanges = changes.length > 0;
  const invalid = changes.some(({ stock }) => !isStockQuantity(stock));

  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  function changeStock(id: string, currentStock: number, value: string) {
    setDrafts((current) => {
      const expectedStock = current[id]?.expectedStock ?? currentStock;
      const next = { ...current };
      if (/^\d+$/.test(value) && Number(value) === expectedStock) delete next[id];
      else next[id] = { expectedStock, value };
      return next;
    });
  }

  async function save() {
    if (!hasChanges || invalid || changes.length > maxInventoryChanges || saving) return;
    setSaving(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/admin/products", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "update-inventory", changes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể lưu tồn kho.");
      setDrafts({});
      setEditing(false);
      setFeedback({ text: `Đã cập nhật tồn kho của ${data.updated} biến thể.`, error: false });
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.products.all });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "Không thể lưu tồn kho.", error: true });
    } finally {
      setSaving(false);
    }
  }

  const data = inventory.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return <>
    <nav className="admin-tabs admin-product-tabs" aria-label="Quản lý sản phẩm">
      <Link className="admin-tab" href={productsHref} onNavigate={(event) => {
        if (saving || (hasChanges && !window.confirm("Rời tab và bỏ các điều chỉnh chưa lưu?"))) event.preventDefault();
      }}>Sản phẩm</Link>
      <span className="admin-tab is-active" aria-current="page">Tồn kho</span>
    </nav>
    <div className="admin-page-heading">
      <h1>Tồn kho</h1>
      <div className="admin-heading-actions">
        {editing ? <>
          <button className="admin-button admin-button--quiet" type="button" disabled={saving} onClick={() => {
            if (hasChanges && !window.confirm("Bỏ tất cả điều chỉnh chưa lưu và tải lại số lượng?")) return;
            setDrafts({});
            setEditing(false);
            setFeedback(undefined);
            void queryClient.invalidateQueries({ queryKey: adminQueryKeys.products.all });
          }}>Hủy điều chỉnh</button>
          <button className="admin-button" type="button" disabled={!hasChanges || invalid || changes.length > maxInventoryChanges || saving} onClick={() => void save()}>
            {saving ? "Đang lưu…" : `Lưu tất cả (${changes.length})`}
          </button>
        </> : <button className="admin-button" type="button" disabled={saving || inventory.isFetching || !data?.total} onClick={() => {
          setFeedback(undefined);
          setEditing(true);
        }}>Nhập hàng/điều chỉnh số lượng</button>}
      </div>
    </div>
    {editing && <p className="admin-muted">Nhập số lượng tồn sau điều chỉnh. Nút lưu áp dụng cho cả các thay đổi ở trang khác.</p>}
    {invalid && <p role="alert">Số lượng phải là số nguyên từ 0 đến 2.147.483.647.</p>}
    {changes.length > maxInventoryChanges && <p role="alert">Mỗi lần lưu tối đa {maxInventoryChanges.toLocaleString("vi-VN")} biến thể.</p>}
    {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    <div className="admin-card">
      <form className="admin-toolbar" onSubmit={(event) => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
        setFilters((current) => ({ ...current, q, page: 1 }));
      }}>
        <label className="admin-search"><Icon name="search" size={17} /><span className="visually-hidden">Tìm sản phẩm</span><input name="q" placeholder="Tìm theo tên, MPN, thương hiệu…" maxLength={80} /></label>
        <button className="admin-button admin-button--quiet" type="submit">Tìm</button>
      </form>
      {!data ? <p className="admin-toolbar" role={inventory.isError ? "alert" : "status"}>
        {inventory.isError ? inventory.error.message : "Đang tải tồn kho…"}
      </p> : data.products.length ? <div className="admin-table-wrap">
        <table className="admin-table admin-inventory-table">
          <thead><tr><th scope="col">Sản phẩm và biến thể</th><th scope="col">Số lượng tồn</th></tr></thead>
          {data.products.map((product) => (
            <tbody key={product.id}>
              <tr className="admin-inventory-product">
                <th scope="rowgroup" colSpan={2}>
                  <div className="admin-identity">
                    {product.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="admin-thumb" src={product.image} alt="" width="42" height="42" loading="lazy" />
                    ) : <span className="admin-thumb admin-thumb--empty">Chưa có ảnh</span>}
                    <span>{product.name}</span>
                  </div>
                </th>
              </tr>
              {(product.variants.length ? product.variants : [null]).map((variant, index) => {
                const variantId = variant?.id;
                const draft = variantId ? drafts[variantId] : undefined;
                return <tr className="admin-inventory-variant" key={variantId ?? index}>
                  <th scope="row">
                    {variant?.name ?? "Chưa có biến thể"}
                    {variant?.mpn && <small className="admin-muted">MPN {variant.mpn}</small>}
                    {variant?.is_active === false && <small className="admin-muted">Đã tắt</small>}
                  </th>
                  <td>{editing && variant && variantId ? <input
                    className="admin-select admin-inventory-stock" inputMode="numeric" maxLength={10}
                    aria-label={`Số lượng tồn của ${product.name} · ${variant.name}`}
                    aria-invalid={draft ? !/^\d+$/.test(draft.value) || !isStockQuantity(Number(draft.value)) : undefined}
                    value={draft?.value ?? String(variant.stock)} disabled={saving}
                    onChange={(event) => changeStock(variantId, variant.stock, event.target.value)}
                  /> : variant?.stock.toLocaleString("vi-VN") ?? "—"}</td>
                </tr>;
              })}
            </tbody>
          ))}
        </table>
      </div> : <p className="admin-toolbar">Không tìm thấy sản phẩm.</p>}
      {data && pages > 1 && <div className="admin-pagination">
        <span>{data.total} sản phẩm</span>
        <div className="admin-pagination__actions">
          <button className="admin-button admin-button--quiet" type="button" disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Trang trước</button>
          <span>Trang {filters.page}/{pages}</span>
          <button className="admin-button admin-button--quiet" type="button" disabled={filters.page >= pages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Trang sau</button>
        </div>
      </div>}
    </div>
  </>;
}
