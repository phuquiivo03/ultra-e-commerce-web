"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/ui/icon";
import { money, type AdminProduct } from "@/lib/admin/types";
import { adminQueryKeys } from "@/lib/admin/query-keys";
import { ProductExportButton } from "./product-export-button";

const labels = { active: "Đang bán", draft: "Bản nháp", hidden: "Đã ẩn" } as const;

function queryLink(current: URLSearchParams, key: string, value?: string) {
  const next = new URLSearchParams(current);
  if (value) next.set(key, value); else next.delete(key);
  if (key !== "page") next.delete("page");
  return `/admin/products${next.toString() ? `?${next}` : ""}`;
}

type ProductListData = { products: AdminProduct[]; total: number; page: number; pageSize: number; stats: { total: number; active: number; draft: number; lowStock: number }; categories: Array<{ id: string; name: string }>; brands: Array<{ id: string; name: string }> };

export function ProductTable({ query, canExport }: { query: string; canExport: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const searchParams = new URLSearchParams(query);
  const filters = Object.fromEntries(searchParams.entries());
  const productQuery = useQuery({
    queryKey: adminQueryKeys.products.list(filters),
    queryFn: async (): Promise<ProductListData> => {
      const response = await fetch("/api/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "list", filters }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể tải danh sách sản phẩm.");
      return data;
    },
    staleTime: 2 * 60 * 1000,
  });
  const cached = productQuery.data;
  if (!cached) return <div className="admin-card" role={productQuery.error ? "alert" : "status"}>{productQuery.error instanceof Error ? productQuery.error.message : "Đang tải sản phẩm…"}</div>;
  const { products, total, page, pageSize, stats, categories, brands } = cached;
  const allSelected = products.length > 0 && products.every((product) => selected.includes(product.id));
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const selectedProducts = products.filter((product) => selected.includes(product.id));
  const toggleAll = () => setSelected(allSelected ? [] : products.map((product) => product.id));
  const performRowAction = async (action: "hide" | "duplicate", id: string) => {
    if (pending || (action === "hide" && !window.confirm("Ẩn sản phẩm khỏi cửa hàng?"))) return;
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể thực hiện thao tác.");
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.products.all });
      if (action === "duplicate") router.push(`/admin/products/${data.id}/edit`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể thực hiện thao tác."); }
    finally { setPending(false); }
  };
  const performBulk = async (status: "active" | "hidden") => {
    if (!selected.length || pending) return;
    if (status === "hidden" && !window.confirm("Ẩn các sản phẩm đã chọn khỏi cửa hàng?")) return;
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "bulk-status", ids: selected, status }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể cập nhật.");
      const failed = Array.isArray(data.results) ? data.results.filter((item: { ok: boolean }) => !item.ok).length : 0;
      setMessage(failed ? `Đã xử lý, ${failed} sản phẩm bị bỏ qua do chưa đủ điều kiện.` : "Đã cập nhật sản phẩm.");
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.products.all });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể cập nhật."); }
    finally { setPending(false); }
  };
  return <>
    <div className="admin-page-heading"><div><span className="admin-eyebrow">VOLT Store · CATALOG</span><h1>Sản phẩm</h1><p>Quản lý thông tin linh kiện, cấu hình bán và trạng thái hiển thị trên cửa hàng.</p></div><div className="admin-heading-actions">{canExport ? <ProductExportButton /> : null}<Link href="/admin/products/new" className="admin-button"><Icon name="plus" size={17} /> Thêm sản phẩm</Link></div></div>
    <div className="admin-stat-grid">
      <Link href={queryLink(searchParams, "status")} className={`admin-stat ${!searchParams.get("status") ? "is-selected" : ""}`}><span className="admin-stat__label">Tổng sản phẩm <Icon name="box" size={16} /></span><strong className="admin-stat__value">{stats.total}</strong><span className="admin-stat__hint">Tất cả trạng thái</span></Link>
      <Link href={queryLink(searchParams, "status", "active")} className={`admin-stat ${searchParams.get("status") === "active" ? "is-selected" : ""}`}><span className="admin-stat__label">Đang bán <Icon name="check" size={16} /></span><strong className="admin-stat__value">{stats.active}</strong><span className="admin-stat__hint">Đang hiển thị công khai</span></Link>
      <Link href={queryLink(searchParams, "inventory", "low")} className={`admin-stat ${searchParams.get("inventory") === "low" ? "is-selected" : ""}`}><span className="admin-stat__label">Sắp hết hàng <Icon name="sliders" size={16} /></span><strong className="admin-stat__value">{stats.lowStock}</strong><span className="admin-stat__hint">Theo ngưỡng từng biến thể</span></Link>
      <Link href={queryLink(searchParams, "status", "draft")} className={`admin-stat ${searchParams.get("status") === "draft" ? "is-selected" : ""}`}><span className="admin-stat__label">Bản nháp <Icon name="book-open" size={16} /></span><strong className="admin-stat__value">{stats.draft}</strong><span className="admin-stat__hint">Chưa xuất bản</span></Link>
    </div>
    <div className="admin-card">
      <div className="admin-tabs">{[["", "Tất cả"], ["active", "Đang bán"], ["draft", "Bản nháp"], ["hidden", "Đã ẩn"]].map(([value, label]) => <Link key={label} href={queryLink(searchParams, "status", value)} className={`admin-tab ${searchParams.get("status") === value || (!searchParams.get("status") && !value) ? "is-active" : ""}`}>{label}</Link>)}</div>
      <form className="admin-toolbar" method="get"><label className="admin-search"><Icon name="search" size={17} /><span className="visually-hidden">Tìm sản phẩm</span><input name="q" defaultValue={searchParams.get("q") ?? ""} placeholder="Tìm theo tên, SKU, MPN, thương hiệu…" maxLength={80} /></label><select name="category" defaultValue={searchParams.get("category") ?? ""} className="admin-select"><option value="">Danh mục</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select><select name="brand" defaultValue={searchParams.get("brand") ?? ""} className="admin-select"><option value="">Thương hiệu</option>{brands.map((brand) => <option value={brand.id} key={brand.id}>{brand.name}</option>)}</select><select name="inventory" defaultValue={searchParams.get("inventory") ?? ""} className="admin-select"><option value="">Tồn kho</option><option value="in">Còn hàng</option><option value="low">Sắp hết hàng</option><option value="out">Hết hàng</option></select><select name="quality" defaultValue={searchParams.get("quality") ?? ""} className="admin-select"><option value="">Chất lượng dữ liệu</option><option value="no-image">Chưa có ảnh</option><option value="no-description">Chưa có mô tả</option><option value="no-specs">Chưa có thông số</option><option value="no-variant">Chưa có biến thể hợp lệ</option><option value="no-category">Chưa có danh mục</option><option value="no-document">Chưa có tài liệu</option></select><select name="sort" defaultValue={searchParams.get("sort") ?? "updated"} className="admin-select"><option value="updated">Mới cập nhật</option><option value="created">Mới tạo</option><option value="name">Tên A–Z</option><option value="price_asc">Giá tăng dần</option><option value="price_desc">Giá giảm dần</option></select><button className="admin-button admin-button--quiet" type="submit">Lọc</button>{searchParams.toString() ? <Link href="/admin/products" className="admin-filter-reset">Xóa bộ lọc</Link> : null}</form>
      {selected.length ? <div className="admin-bulk"><strong>Đã chọn {selected.length} sản phẩm</strong><select className="admin-select" aria-label="Thao tác hàng loạt" defaultValue="" onChange={(event) => { const value = event.target.value; event.currentTarget.value = ""; if (value === "active" || value === "hidden") void performBulk(value); }} disabled={pending}><option value="">Thao tác hàng loạt…</option><option value="active">Xuất bản</option><option value="hidden">Ẩn sản phẩm</option></select>{message ? <span role="status">{message}</span> : null}</div> : null}
      {products.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Chọn tất cả sản phẩm trong trang" /></th><th>Sản phẩm</th><th>Danh mục</th><th>Thương hiệu</th><th>Giá</th><th>Tồn kho</th><th>Trạng thái</th><th>Cập nhật</th><th><span className="visually-hidden">Thao tác</span></th></tr></thead><tbody>{products.map((product) => { const active = product.variants.filter((variant) => variant.is_active); const stock = active.reduce((sum, variant) => sum + variant.stock, 0); const low = active.some((variant) => variant.stock >= variant.min_order_qty && variant.stock <= variant.low_stock_threshold); const out = active.length === 0 || active.every((variant) => variant.stock < variant.min_order_qty); return <tr key={product.id}><td><input type="checkbox" checked={selected.includes(product.id)} onChange={() => setSelected((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])} aria-label={`Chọn ${product.name}`} /></td><td><div className="admin-identity">{product.images[0]?.url ? <img className="admin-thumb" src={product.images[0].url} alt="" width="42" height="42" /> : <span className="admin-thumb admin-thumb--empty">Chưa có ảnh</span>}<div><Link href={`/admin/products/${product.id}/edit`}>{product.name}</Link><small>{product.sku}{product.mpn ? ` · MPN ${product.mpn}` : ""}</small></div></div></td><td>{product.category_name ?? <span className="admin-muted">Chưa chọn</span>}</td><td>{product.brand_name ?? <span className="admin-muted">Chưa chọn</span>}</td><td>{money(product.price_from)}{product.price_to && product.price_to !== product.price_from ? <span className="admin-muted">đến {money(product.price_to)}</span> : null}</td><td className={out ? "admin-stock--out" : low ? "admin-stock--low" : ""}>{out ? "Hết hàng" : `${stock.toLocaleString("vi-VN")} chiếc`}{low && !out ? <span className="admin-muted">Sắp hết</span> : null}</td><td><span className={`admin-status admin-status--${product.status}`}>{labels[product.status]}</span></td><td><time dateTime={product.updated_at}>{new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(product.updated_at))}</time></td><td><div className="admin-actions"><Link href={`/admin/products/${product.id}/edit`} className="admin-action-link" title="Chỉnh sửa"><Icon name="arrow-right" size={16} /></Link><Link href={`/admin/products/${product.id}/preview`} className="admin-action-link" title="Xem trước"><Icon name="book-open" size={16} /></Link><button type="button" className="admin-action-link" title="Nhân bản" onClick={() => void performRowAction("duplicate", product.id)} disabled={pending}><Icon name="copy" size={16} /></button>{product.status === "active" ? <button type="button" className="admin-action-link" title="Ẩn sản phẩm" onClick={() => void performRowAction("hide", product.id)} disabled={pending}><Icon name="close" size={16} /></button> : null}</div></td></tr>; })}</tbody></table></div> : <div className="admin-empty-state"><Icon name="box" size={30} /><strong>{total ? "Không có sản phẩm phù hợp" : "Chưa có sản phẩm"}</strong><p>{total ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Bắt đầu bằng cách thêm sản phẩm đầu tiên vào catalog."}</p>{total ? <Link href="/admin/products" className="admin-filter-reset">Xóa bộ lọc</Link> : <Link href="/admin/products/new" className="admin-button">Thêm sản phẩm</Link>}</div>}
      <div className="admin-pagination"><span>{total ? `Hiển thị ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} trên ${total} sản phẩm` : "0 sản phẩm"}</span><div className="admin-pagination__actions">{page > 1 ? <Link href={queryLink(searchParams, "page", String(page - 1))}>←</Link> : null}<span className="admin-muted">Trang {page}/{pages}</span>{page < pages ? <Link href={queryLink(searchParams, "page", String(page + 1))}>→</Link> : null}</div></div>
    </div>
    {selectedProducts.length && message ? <p role="status" className="admin-muted">{message}</p> : null}
  </>;
}
