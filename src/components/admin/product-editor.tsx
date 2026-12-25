"use client";

import { toast } from "react-toastify";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "nextjs-toploader/app";
import { Icon } from "@/components/ui/icon";
import { ProductBadge } from "@/components/product-badge";
import { normalizeProductTags, parseProductTags } from "@/lib/product-tags";
import { defaultVariant, normalizeDefaultVariant, slugify, syncPrimaryVariantSku, type AdminProduct, type AdminReferenceData, type AdminVariant } from "@/lib/admin/types";
import { compatibleSpecs, effectiveSpecDefinitions } from "@/lib/spec-definitions";
import { invalidateAdminCache } from "@/lib/admin/cache-events";
import { discountedPrice, parseDiscountPercent } from "@/lib/product-discount";
import { currency } from "@/lib/format";
import { articleContentMaxBytes } from "@/lib/admin/articles";
import { RichTextEditor, useRichTextEditor } from "./rich-text-editor";

const sections = [
  ["basic", "Thông tin cơ bản"], ["media", "Hình ảnh sản phẩm"], ["pricing", "Giá bán và tồn kho"], ["variants", "Biến thể sản phẩm"], ["tiers", "Giá theo số lượng"], ["specs", "Thông số kỹ thuật"], ["description", "Mô tả sản phẩm"], ["documents", "Tài liệu kỹ thuật"], ["package", "Đóng gói và bảo hành"], ["related", "Sản phẩm liên quan"], ["seo", "SEO và hiển thị"],
] as const;


function emptyProduct(): AdminProduct {
  return { id: "", name: "", tags: [], discount_percent: 0, sku: "", mpn: null, slug: "", category_id: null, category_name: null, brand_id: null, brand_name: null, short_spec: null, selling_unit: "cái", description: null, specs: {}, package_contents: [], technical_warnings: [], datasheet_url: null, warranty_months: 0, is_genuine: null, data_verified: false, genuineness_evidence: null, is_featured: false, is_new: false, is_bestseller: false, status: "draft", price_from: null, price_to: null, in_stock: false, updated_at: "", created_at: "", images: [], documents: [], variants: [defaultVariant()] };
}

export function ProductEditor({ initialProduct, references }: { initialProduct: AdminProduct | null; references: AdminReferenceData }) {
  const router = useRouter();
  const [product, setProduct] = useState<AdminProduct>(() => initialProduct ?? emptyProduct());
  const [savedCategoryId, setSavedCategoryId] = useState(product.category_id);
  const [tagInput, setTagInput] = useState(() => initialProduct?.tags?.join(", ") ?? "");
  const [variants, setVariants] = useState<AdminVariant[]>(() => normalizeDefaultVariant(initialProduct?.variants.length ? initialProduct.variants.map((variant) => ({ ...variant, expected_stock: variant.stock })) : [defaultVariant()]));
  const [activeSection, setActiveSection] = useState("basic");
  const [mutating, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const pending = mutating || refreshing;
  const [dirty, setDirty] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingImageId, setDeletingImageId] = useState<string | null>(null);
  const descriptionChanged = useRef(false);
  const plainDescription = initialProduct?.description;
  const description = useRichTextEditor({
    content: initialProduct?.description_html || (plainDescription ? {
      type: "doc",
      content: plainDescription.split(/\r?\n(?:\r?\n)+/).map((paragraph) => ({
        type: "paragraph",
        content: paragraph.split(/\r?\n/).flatMap((line, index) => [
          ...(index ? [{ type: "hardBreak" }] : []),
          ...(line ? [{ type: "text", text: line }] : []),
        ]),
      })),
    } : ""),
    labelId: "product-description-label",
    imageEndpoint: `/api/admin/articles/images?scope=product${product.id ? `&productId=${product.id}` : ""}`,
    onUpdate: () => {
      descriptionChanged.current = true;
      setDirty(true);
    },
  });
  const mediaBusy = uploading || deletingImageId !== null || description.uploadingImage;
  const [imageUploadStatus, setImageUploadStatus] = useState("");
  const { categoryOptions, currentCategory, definitions } = useMemo(() => {
    const categoriesById = new Map(references.categories.map((category) => [category.id, category]));
    const categoryPath = (id: string | null) => {
      const path = new Map<string, AdminReferenceData["categories"][number]>();
      let category = id ? categoriesById.get(id) : undefined;
      while (category && !path.has(category.id)) {
        path.set(category.id, category);
        category = category.parent_id ? categoriesById.get(category.parent_id) : undefined;
      }
      return [...path.values()];
    };
    return {
      categoryOptions: references.categories.filter((category) =>
        category.is_active && (product.status !== "active" || categoryPath(category.id).every((ancestor) => ancestor.is_active))),
      currentCategory: product.category_id ? categoriesById.get(product.category_id) : undefined,
      definitions: effectiveSpecDefinitions(references.specs, categoryPath(product.category_id).map(({ id }) => id)),
    };
  }, [references.categories, references.specs, product.category_id, product.status]);
  const categoryChanged = product.category_id !== savedCategoryId;
  const specTypes = new Map(definitions.map(({ key, data_type }) => [key, data_type]));
  const specsForSave = categoryChanged ? compatibleSpecs(product.specs, specTypes) : product.specs;
  const variantsForSave = categoryChanged
    ? variants.map((variant) => ({ ...variant, specs: compatibleSpecs(variant.specs, specTypes) }))
    : variants;
  const hasIncompatibleSpecs = categoryChanged && (
    Object.keys(product.specs).length !== Object.keys(specsForSave).length ||
    variants.some((variant, index) => Object.keys(variant.specs).length !== Object.keys(variantsForSave[index].specs).length)
  );
  const ready = useMemo(() => {
    const active = variants.filter((variant) => variant.is_active);
    return [
      ["Tên sản phẩm", Boolean(product.name.trim()), "basic"],
      ["SKU sản phẩm", Boolean(product.sku.trim()), "basic"],
      ["Đường dẫn", Boolean(product.slug.trim()), "basic"],
      ["Danh mục", Boolean(product.category_id), "basic"],
      ["Đã kiểm tra thông tin", product.data_verified, "seo"],
      ["Ảnh sản phẩm", product.images.length > 0, "media"],
      ["Biến thể hợp lệ", active.length > 0 && active.every((variant) => variant.sku.trim() && variant.price >= 0), "variants"],
      ["Biến thể mặc định", active.filter((variant) => variant.is_default).length === 1, "variants"],
      ...definitions.filter((definition) => definition.is_required).map((definition) => [definition.label, specsForSave[definition.key] != null && specsForSave[definition.key] !== "", "specs"] as [string, boolean, string]),
    ] as Array<[string, boolean, string]>;
  }, [definitions, product, specsForSave, variants]);
  const complete = ready.filter(([, value]) => value).length;
  useEffect(() => { const onBeforeUnload = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } }; window.addEventListener("beforeunload", onBeforeUnload); return () => window.removeEventListener("beforeunload", onBeforeUnload); }, [dirty]);
  const showToast = (message: string, tone: "error" | "success" = "error") =>
    toast[tone](message, { role: tone === "error" ? "alert" : "status" });
  const updateProduct = (patch: Partial<AdminProduct>) => {
    if (patch.sku !== undefined) {
      const nextSku = patch.sku;
      setVariants((current) => syncPrimaryVariantSku(current, product.sku, nextSku));
    }
    setProduct((current) => ({ ...current, ...patch }));
    setDirty(true);
  };
  const updateVariant = (index: number, patch: Partial<AdminVariant>) => { setVariants((current) => current.map((variant, position) => position === index ? { ...variant, ...patch } : variant)); setDirty(true); };
  const updateTier = (variantIndex: number, tierIndex: number, patch: Partial<AdminVariant["tiers"][number]>) => {
    setVariants((current) => current.map((variant, position) => position === variantIndex
      ? { ...variant, tiers: variant.tiers.map((tier, index) => index === tierIndex ? { ...tier, ...patch } : tier) }
      : variant));
    setDirty(true);
  };
  const save = async () => {
    if (pending || mediaBusy) return;
    const editor = description.editor;
    const html = descriptionChanged.current ? editor?.getHTML() : undefined;
    if (html !== undefined && new TextEncoder().encode(html).byteLength > articleContentMaxBytes) {
      showToast("Nội dung mô tả vượt giới hạn dung lượng.");
      return;
    }
    editor?.setEditable(false, false);
    setPending(true);
    try {
      const productToSave = {
        ...product,
        specs: specsForSave,
        description_html: html,
        description: html !== undefined ? editor?.getText() : product.description,
        discount_percent: parseDiscountPercent(product.discount_percent),
        tags: parseProductTags(product.tags),
        package_contents: product.package_contents.map((item) => typeof item === "string" ? item.trim() : item).filter((item) => item !== ""),
        technical_warnings: product.technical_warnings.map((item) => String(item).trim()).filter(Boolean),
      };
      const response = await fetch("/api/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "save", id: product.id || undefined, expectedUpdatedAt: product.updated_at || undefined, product: productToSave, variants: variantsForSave }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể lưu sản phẩm.");
      invalidateAdminCache("products");
      setProduct((current) => ({ ...current, specs: categoryChanged ? compatibleSpecs(current.specs, specTypes) : current.specs, description: productToSave.description ?? null, id: data.id ?? current.id, updated_at: data.updatedAt ?? current.updated_at }));
      if (categoryChanged) {
        setVariants((current) => current.map((variant) => ({ ...variant, specs: compatibleSpecs(variant.specs, specTypes) })));
        setSavedCategoryId(product.category_id);
      }
      descriptionChanged.current = false;
      setDirty(false); showToast(product.id ? "Đã lưu thay đổi." : "Đã lưu bản nháp.", "success");
      if (!product.id && data.id) router.replace(`/admin/products/${data.id}/edit`);
    } catch (error) { showToast(error instanceof Error ? error.message : "Không thể lưu sản phẩm."); }
    finally {
      if (editor && !editor.isDestroyed) editor.setEditable(true, false);
      setPending(false);
    }
  };
  const publish = async () => {
    if (pending || mediaBusy) return;
    if (!product.id || dirty) { showToast("Hãy lưu sản phẩm trước khi xuất bản."); return; }
    if (ready.some(([, value]) => !value)) { showToast("Sản phẩm còn thiếu thông tin bắt buộc trong checklist."); return; }
    setPending(true);
    try { const response = await fetch("/api/admin/products/publish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: product.id }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Chưa thể xuất bản sản phẩm."); invalidateAdminCache("products"); startRefresh(() => router.refresh()); showToast("Đã xuất bản sản phẩm.", "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể xuất bản sản phẩm."); } finally { setPending(false); }
  };
  const deleteImage = async (imageId: string) => {
    if (!product.id || pending || mediaBusy) return;
    if (!window.confirm("Xoá ảnh này khỏi sản phẩm? Thao tác này có hiệu lực ngay.")) return;
    setDeletingImageId(imageId);
    try {
      const response = await fetch("/api/admin/media", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: product.id, imageId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không thể xoá ảnh.");
      setProduct((current) => ({ ...current, images: current.images.filter((image) => image.id !== imageId) }));
      invalidateAdminCache("products");
      showToast(data.warning ?? "Đã xoá ảnh khỏi sản phẩm.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Không thể xoá ảnh.");
    } finally {
      setDeletingImageId(null);
    }
  };
  const hide = async () => { if (!product.id || !window.confirm("Ẩn sản phẩm khỏi cửa hàng?")) return; setPending(true); try { const response = await fetch("/api/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "hide", id: product.id }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Không thể ẩn sản phẩm."); invalidateAdminCache("products"); setProduct((current) => ({ ...current, status: "hidden", updated_at: data.updatedAt ?? current.updated_at })); showToast("Đã ẩn sản phẩm.", "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Không thể ẩn sản phẩm."); } finally { setPending(false); } };
  const uploadImage = async (file: File) => { if (!product.id) { showToast("Hãy lưu sản phẩm trước khi tải ảnh lên."); return; } if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) { showToast("Ảnh phải là JPEG, PNG hoặc WebP và nhỏ hơn 10 MB."); return; } setUploading(true); setImageUploadStatus("Đang chuyển ảnh sang WebP và lưu vào sản phẩm…"); try { const body = new FormData(); body.set("productId", product.id); body.set("file", file); const response = await fetch("/api/admin/media", { method: "POST", body }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Không thể tải ảnh."); setProduct((current) => ({ ...current, images: [...current.images, data.image] })); invalidateAdminCache("products"); setDirty(true); showToast("Đã chuyển ảnh sang WebP và liên kết vào sản phẩm.", "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Không thể tải ảnh."); } finally { setUploading(false); setImageUploadStatus(""); } };
  const uploadDocument = async (file: File) => { if (!product.id) { showToast("Hãy lưu sản phẩm trước khi tải tài liệu lên."); return; } if (file.type !== "application/pdf" || file.size > 25 * 1024 * 1024) { showToast("Tài liệu phải là PDF và nhỏ hơn 25 MB."); return; } setUploading(true); try { const body = new FormData(); body.set("productId", product.id); body.set("kind", "document"); body.set("title", file.name.replace(/\.pdf$/i, "")); body.set("documentType", "datasheet"); body.set("file", file); const response = await fetch("/api/admin/media", { method: "POST", body }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Không thể tải tài liệu."); setProduct((current) => ({ ...current, documents: [...current.documents, data.document] })); showToast("Đã tải tài liệu kỹ thuật.", "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Không thể tải tài liệu."); } finally { setUploading(false); } };
  const addImageUrl = async () => { if (!product.id || !/^https:\/\//i.test(imageUrl)) { showToast("Nhập URL HTTPS hợp lệ sau khi đã lưu sản phẩm."); return; } setUploading(true); try { const response = await fetch("/api/admin/media", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: product.id, url: imageUrl }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Không thể thêm ảnh."); setProduct((current) => ({ ...current, images: [...current.images, data.image] })); setImageUrl(""); showToast("Đã thêm ảnh vào sản phẩm.", "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Không thể thêm ảnh."); } finally { setUploading(false); } };
  return <>
    <div className="admin-editor-header"><div className="admin-editor-header__state"><Link href="/admin/products" className="admin-action-link" aria-label="Quay lại danh sách"><Icon name="chevron-right" size={17} className="admin-collapse__icon" /></Link><span>{product.id ? "Chỉnh sửa sản phẩm" : "Sản phẩm mới"}</span>{dirty ? <strong>· Chưa lưu</strong> : null}</div><div className="admin-heading-actions"><Link href={product.id ? `/admin/products/${product.id}/preview` : "#"} className="admin-button admin-button--quiet">Xem trước</Link><button type="button" className="admin-button admin-button--quiet" disabled={pending || mediaBusy} onClick={save}>{pending ? "Đang lưu…" : product.id ? "Lưu thay đổi" : "Lưu bản nháp"}</button>{product.status === "active" ? <button type="button" className="admin-button admin-button--quiet" disabled={pending || mediaBusy} onClick={hide}>Ẩn sản phẩm</button> : <button type="button" className="admin-button" disabled={pending || mediaBusy} onClick={publish}>Xuất bản</button>}</div></div>
    <div className="admin-page-heading"><div><span className="admin-eyebrow">{product.id ? `SKU ${product.sku || "chưa đặt"}` : "TẠO CATALOG"}</span><h1>{product.name || "Thêm sản phẩm"}</h1><p>Nhập dữ liệu kỹ thuật theo từng phần. Bạn có thể lưu bản nháp khi chưa hoàn thiện.</p></div></div>
    <div className="admin-editor-layout"><nav className="admin-editor-nav" aria-label="Các phần sản phẩm">{sections.map(([id, label]) => <a key={id} href={`#${id}`} className={activeSection === id ? "is-active" : ""} onClick={() => setActiveSection(id)}>{label}</a>)}</nav><div className="admin-editor-content">
      <section className="admin-editor-section" id="basic"><h2>Thông tin cơ bản</h2><p className="admin-editor-section__intro">Thông tin định danh giúp đội vận hành và khách hàng nhận biết đúng linh kiện.</p><div className="admin-form-grid"><div className="admin-field admin-field--full"><label htmlFor="product-name">Tên sản phẩm <em>*</em></label><input id="product-name" value={product.name} onChange={(event) => updateProduct({ name: event.target.value, slug: product.slug || slugify(event.target.value) })} /></div><div className="admin-field"><label htmlFor="product-sku">SKU sản phẩm <em>*</em></label><input id="product-sku" value={product.sku} onChange={(event) => updateProduct({ sku: event.target.value })} placeholder="Ví dụ: MM-ESP32-001" /></div><div className="admin-field"><label htmlFor="product-mpn">Manufacturer Part Number</label><input id="product-mpn" value={product.mpn ?? ""} onChange={(event) => updateProduct({ mpn: event.target.value })} /></div><div className="admin-field">
        <label htmlFor="product-category">Danh mục <em>*</em></label>
        <select id="product-category" value={product.category_id ?? ""} disabled={pending} aria-describedby={hasIncompatibleSpecs ? "product-category-specs" : undefined} onChange={(event) => updateProduct({ category_id: event.target.value || null, category_name: categoryOptions.find((category) => category.id === event.target.value)?.name ?? null })}>
          <option value="" disabled={product.status === "active"}>Chọn danh mục</option>
          {currentCategory && !categoryOptions.includes(currentCategory) ? <option value={currentCategory.id} disabled>{currentCategory.name} (đang ẩn)</option> : null}
          {categoryOptions.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
        </select>
        {hasIncompatibleSpecs ? <small id="product-category-specs" role="status">Thông số sản phẩm và biến thể không phù hợp với danh mục mới sẽ được bỏ khi lưu.</small> : null}
      </div><div className="admin-field"><label htmlFor="product-brand">Thương hiệu</label><select id="product-brand" value={product.brand_id ?? ""} onChange={(event) => updateProduct({ brand_id: event.target.value || null, brand_name: references.brands.find((brand) => brand.id === event.target.value)?.name ?? null })}><option value="">Chưa chọn</option>{references.brands.map((brand) => <option value={brand.id} key={brand.id}>{brand.name}</option>)}</select></div><div className="admin-field"><label htmlFor="product-unit">Đơn vị bán</label><select id="product-unit" value={product.selling_unit ?? "cái"} onChange={(event) => updateProduct({ selling_unit: event.target.value } as Partial<AdminProduct>)}><option>cái</option><option>bộ</option><option>gói</option><option>mét</option><option>cuộn</option><option>hộp</option></select></div><div className="admin-field"><label htmlFor="product-slug">Đường dẫn (slug) <em>*</em></label><input id="product-slug" value={product.slug} onChange={(event) => updateProduct({ slug: slugify(event.target.value) })} /></div><div className="admin-field"><label htmlFor="product-short-spec">Thông số ngắn</label><input id="product-short-spec" value={product.short_spec ?? ""} onChange={(event) => updateProduct({ short_spec: event.target.value })} placeholder="Ví dụ: 3.3V · Wi-Fi · 30 chân" /></div>
        <div className="admin-field admin-field--full">
          <label htmlFor="product-tags">Tag sản phẩm</label>
          <input
            id="product-tags"
            value={tagInput}
            onChange={(event) => {
              setTagInput(event.target.value);
              updateProduct({ tags: normalizeProductTags(event.target.value.split(",")) });
            }}
            placeholder="Ví dụ: Mới, Bán chạy, Ưu đãi"
            aria-describedby="product-tags-help"
          />
          <small id="product-tags-help">Ngăn cách các tag bằng dấu phẩy. Tối đa 3 tag, mỗi tag 24 ký tự. Badge hiển thị ở góc trên bên trái ảnh sản phẩm.</small>
          {product.tags.length ? (
            <div className="admin-product-tags">
              <small>Xem trước badge</small>
              <ul aria-label="Tag sản phẩm đã gắn">
                {product.tags.map((tag, index) => (
                  <li key={tag}>
                    <ProductBadge label={tag} attached={index === 0} />
                    <button
                      type="button"
                      aria-label={`Xóa tag ${tag}`}
                      onClick={() => {
                        const tags = product.tags.filter((item) => item !== tag);
                        setTagInput(tags.join(", "));
                        updateProduct({ tags });
                      }}
                    ><Icon name="close" size={14} /></button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div></section>
      <section className="admin-editor-section" id="media">
        <h2>Hình ảnh sản phẩm</h2>
        <p className="admin-editor-section__intro">Nhận ảnh JPEG, PNG hoặc WebP tối đa 10 MB; hệ thống tự chuyển sang WebP trước khi lưu. Ảnh đầu tiên được dùng làm ảnh chính.</p>
        <div className="admin-form-grid">
          <div className="admin-field">
            <label htmlFor="product-image">Tải ảnh lên</label>
            <input id="product-image" type="file" accept="image/jpeg,image/png,image/webp" disabled={pending || mediaBusy || !product.id} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file); event.currentTarget.value = ""; }} />
            <small>{product.id ? "Ảnh WebP được lưu vào Storage sau khi xác thực quyền." : "Lưu bản nháp trước khi tải ảnh."}</small>
          </div>
          <div className="admin-field">
            <label htmlFor="image-url">Thêm URL ảnh HTTPS</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input id="image-url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://…" />
              <button type="button" className="admin-button admin-button--quiet" onClick={() => void addImageUrl()} disabled={pending || mediaBusy || !product.id}>Thêm</button>
            </div>
          </div>
        </div>
        {uploading && imageUploadStatus ? <div className="admin-upload-status" role="status" aria-live="polite"><span className="admin-upload-spinner" aria-hidden="true" /><span>{imageUploadStatus}</span></div> : null}
        {product.images.length ? (
          <ul className="admin-inline-list admin-product-images" aria-label="Ảnh sản phẩm">
            {product.images.map((image, index) => (
              <li key={image.id}>
                <span className="admin-product-image__details">
                  <Image className="admin-thumb" src={image.url} alt={image.alt_text ?? ""} width={42} height={42} unoptimized />
                  <span className="admin-product-image__copy">
                    <strong>{index === 0 ? "Ảnh chính" : `Ảnh ${index + 1}`}</strong>
                    <small title={image.url}>{image.url}</small>
                  </span>
                </span>
                <button type="button" className="admin-button admin-button--quiet admin-product-image__delete" disabled={pending || mediaBusy} aria-label={index === 0 ? "Xoá ảnh chính" : `Xoá ảnh ${index + 1}`} aria-busy={deletingImageId === image.id} onClick={() => void deleteImage(image.id)}>
                  <Icon name="close" size={15} />
                  {deletingImageId === image.id ? "Đang xoá…" : "Xoá ảnh"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="admin-muted">Chưa có ảnh. Có thể lưu bản nháp trước khi bổ sung media.</p>}
      </section>
      <section className="admin-editor-section" id="pricing"><h2>Giá bán và tồn kho</h2><p className="admin-editor-section__intro">Mỗi sản phẩm dùng chung mô hình biến thể, kể cả sản phẩm chỉ có một cấu hình.</p><div className="admin-form-grid"><div className="admin-field"><label>Giá niêm yết</label><input value={variants[0]?.price ?? 0} type="number" min="0" step="1" onChange={(event) => updateVariant(0, { price: Number(event.target.value) })} /></div><div className="admin-field"><label htmlFor="product-discount">Giảm giá trực tiếp (%)</label><input id="product-discount" type="number" min="0" max="100" step="1" value={product.discount_percent} onChange={(event) => updateProduct({ discount_percent: event.target.value === "" ? 0 : event.target.valueAsNumber })} aria-describedby="product-discount-help" /><small id="product-discount-help">Từ 0 đến 100%. Nhập 0 để tắt. Áp dụng cho mọi biến thể và giá theo số lượng.</small></div><div className="admin-field"><label>Giá sau giảm</label><output className="admin-discount-preview">{currency.format(discountedPrice(variants[0]?.price ?? 0, product.discount_percent))}</output><small>Giá của biến thể mặc định, chưa gồm voucher và phí vận chuyển.</small></div><div className="admin-field"><label>Tồn kho</label><input value={variants[0]?.stock ?? 0} type="number" min="0" step="1" onChange={(event) => updateVariant(0, { stock: Number(event.target.value) })} /></div><div className="admin-field"><label>Số lượng tối thiểu</label><input value={variants[0]?.min_order_qty ?? 1} type="number" min="1" step="1" onChange={(event) => updateVariant(0, { min_order_qty: Number(event.target.value) })} /></div><div className="admin-field"><label>Ngưỡng sắp hết hàng</label><input value={variants[0]?.low_stock_threshold ?? 5} type="number" min="0" step="1" onChange={(event) => updateVariant(0, { low_stock_threshold: Number(event.target.value) })} /></div></div></section>
      <section className="admin-editor-section" id="variants"><h2>Biến thể sản phẩm</h2>
      <p className="admin-editor-section__intro">Biến thể đầu tiên tự nhận SKU sản phẩm và luôn là mặc định. Không thể xóa biến thể mặc định hoặc chọn biến thể khác làm mặc định.</p>
      <div className="admin-variant-list">{variants.map((variant, index) => <div className="admin-variant-row" key={variant.id ?? index}>
        <div className="admin-field"><label>Tên cấu hình</label><input value={variant.name} onChange={(event) => updateVariant(index, { name: event.target.value })} /></div>
        <div className="admin-field"><label>SKU</label><input value={variant.sku} onChange={(event) => updateVariant(index, { sku: event.target.value })} /></div>
        <div className="admin-field"><label>Giá niêm yết (VND)</label><input type="number" min="0" value={variant.price} onChange={(event) => updateVariant(index, { price: Number(event.target.value) })} /><small>Sau giảm: {currency.format(discountedPrice(variant.price, product.discount_percent))}</small></div>
        <div className="admin-field"><label>Tồn kho</label><input type="number" min="0" value={variant.stock} onChange={(event) => updateVariant(index, { stock: Number(event.target.value) })} /></div>
        <label className="admin-field__checkbox"><input type="checkbox" checked={variant.is_default} disabled /> Mặc định</label>
        {!variant.is_default && variants.length > 1 ? <button type="button" className="admin-action-link" title="Xóa biến thể" onClick={() => {
          setVariants((current) => normalizeDefaultVariant(current.filter((item, position) => item.is_default || position !== index)));
          setDirty(true);
        }}><Icon name="close" size={16} /></button> : null}
      </div>)}</div>
      <button type="button" className="admin-button admin-button--quiet admin-add-row" onClick={() => { setVariants((current) => normalizeDefaultVariant([...current, { ...defaultVariant(), is_default: false, name: `Cấu hình ${current.length + 1}` }])); setDirty(true); }}><Icon name="plus" size={16} /> Thêm biến thể</button></section>
      <section className="admin-editor-section" id="tiers">

        <h2>Giá theo số lượng</h2>
        <p className="admin-editor-section__intro">Bậc giá dùng cùng quy tắc với giỏ hàng: chọn bậc cao nhất không vượt quá số lượng mua. Số lượng phải theo bước mua; giá không cao hơn giá niêm yết hoặc bậc trước.</p>
        {variants.map((variant, index) => <div key={variant.id ?? index} style={{ marginBottom: 18 }}>
          <strong style={{ display: "block", marginBottom: 8, fontSize: 12 }}>{variant.name}</strong>
          <div className="admin-inline-list">{variant.tiers.map((tier, tierIndex) => <li key={tier.id ?? tierIndex}>
            <div className="admin-form-grid admin-form-grid--three" style={{ width: "100%", alignItems: "end" }}>
              <div className="admin-field"><label htmlFor={`tier-qty-${index}-${tierIndex}`}>Số lượng tối thiểu</label><input id={`tier-qty-${index}-${tierIndex}`} type="number" min={variant.min_order_qty} step={variant.quantity_step} value={tier.min_qty} onChange={(event) => updateTier(index, tierIndex, { min_qty: Number(event.target.value) })} /></div>
              <div className="admin-field"><label htmlFor={`tier-price-${index}-${tierIndex}`}>Giá mỗi đơn vị (VND)</label><input id={`tier-price-${index}-${tierIndex}`} type="number" min="0" step="1" value={tier.price} onChange={(event) => updateTier(index, tierIndex, { price: Number(event.target.value) })} /></div>
              <button type="button" className="admin-button admin-button--quiet" onClick={() => updateVariant(index, { tiers: variant.tiers.filter((_, position) => position !== tierIndex) })}>Xóa bậc</button>
            </div>
          </li>)}</div>
          <button type="button" className="admin-filter-reset" style={{ marginTop: 8 }} onClick={() => {
            const minQty = variant.min_order_qty + variant.quantity_step;
            const previousMinQty = variant.tiers.at(-1)?.min_qty ?? variant.min_order_qty;
            updateVariant(index, { tiers: [...variant.tiers, { min_qty: Math.max(2, minQty, previousMinQty + variant.quantity_step), price: variant.price }] });
          }}>+ Thêm bậc giá</button>
        </div>)}
      </section>
      <section className="admin-editor-section" id="specs"><h2>Thông số kỹ thuật</h2><p className="admin-editor-section__intro">Các trường được sinh từ định nghĩa của danh mục. Giá trị chưa biết được để trống.</p>{product.category_id && definitions.length ? <div className="admin-form-grid">{definitions.map((definition) => { const value = specsForSave[definition.key]; return <div className="admin-field" key={definition.id}><label htmlFor={`spec-${definition.key}`}>{definition.label}{definition.unit ? ` (${definition.unit})` : ""}{definition.is_required ? <em> *</em> : null}</label>{definition.data_type === "boolean" ? <select id={`spec-${definition.key}`} value={value === true ? "true" : value === false ? "false" : ""} onChange={(event) => updateProduct({ specs: { ...product.specs, [definition.key]: event.target.value === "" ? undefined : event.target.value === "true" } })}><option value="">Chưa xác định</option><option value="true">Có</option><option value="false">Không</option></select> : definition.data_type.includes("array") ? <input id={`spec-${definition.key}`} value={Array.isArray(value) ? value.join(", ") : ""} onChange={(event) => updateProduct({ specs: { ...product.specs, [definition.key]: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) } })} placeholder="Phân tách bằng dấu phẩy" /> : <input id={`spec-${definition.key}`} type={definition.data_type === "number" ? "number" : "text"} value={value == null ? "" : String(value)} onChange={(event) => updateProduct({ specs: { ...product.specs, [definition.key]: definition.data_type === "number" ? (event.target.value === "" ? undefined : Number(event.target.value)) : event.target.value } })} />}</div>; })}</div> : <div className="admin-empty-state"><strong>{product.category_id ? "Danh mục chưa có định nghĩa thông số" : "Chọn danh mục để sinh biểu mẫu"}</strong><p>Định nghĩa được quản lý tại mục Thông số kỹ thuật.</p></div>}</section>
      <section className="admin-editor-section article-writing" id="description" aria-labelledby="product-description-label">
        <h2 id="product-description-label">Mô tả sản phẩm</h2>
        <fieldset className="product-description-editor" disabled={pending || description.uploadingImage}>
          <RichTextEditor {...description} />
        </fieldset>
      </section>
      <section className="admin-editor-section" id="documents"><h2>Tài liệu kỹ thuật</h2><p className="admin-editor-section__intro">Lưu datasheet tương thích với storefront và quản lý nhiều tài liệu theo loại.</p><div className="admin-field"><label htmlFor="datasheet">URL datasheet HTTPS</label><input id="datasheet" type="url" value={product.datasheet_url ?? ""} onChange={(event) => updateProduct({ datasheet_url: event.target.value })} placeholder="https://…" /></div><div className="admin-field" style={{ marginTop: 12 }}><label htmlFor="document-file">Tải PDF</label><input id="document-file" type="file" accept="application/pdf" disabled={pending || mediaBusy || !product.id} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadDocument(file); event.currentTarget.value = ""; }} /><small>{product.id ? "PDF tối đa 25 MB." : "Lưu bản nháp trước khi tải tài liệu."}</small></div>{product.documents.length ? <ul className="admin-inline-list" style={{ marginTop: 14 }}>{product.documents.map((document) => <li key={document.id}><span><strong>{document.title}</strong><small>{document.document_type} · {document.url}</small></span></li>)}</ul> : <p className="admin-muted" style={{ marginTop: 12 }}>Chưa có tài liệu bổ sung. Có thể thêm PDF từ Storage sau khi sản phẩm đã lưu.</p>}</section>
      <section className="admin-editor-section" id="package"><h2>Đóng gói và bảo hành</h2><p className="admin-editor-section__intro">Mỗi dòng là một thành phần trong hộp hoặc một cảnh báo kỹ thuật ngắn.</p><div className="admin-form-grid"><div className="admin-field"><label htmlFor="package-contents">Thành phần đóng gói</label><textarea id="package-contents" value={product.package_contents.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join("\n")} onChange={(event) => updateProduct({ package_contents: event.target.value.split("\n") })} /></div><div className="admin-field"><label htmlFor="warnings">Cảnh báo kỹ thuật</label><textarea id="warnings" value={product.technical_warnings.map((item) => String(item)).join("\n")} onChange={(event) => updateProduct({ technical_warnings: event.target.value.split("\n") })} /></div><div className="admin-field"><label htmlFor="warranty">Bảo hành (tháng)</label><input id="warranty" type="number" min="0" value={product.warranty_months} onChange={(event) => updateProduct({ warranty_months: Number(event.target.value) })} /></div></div></section>
      <section className="admin-editor-section" id="related"><h2>Sản phẩm liên quan</h2><p className="admin-editor-section__intro">Quan hệ tương thích và mua cùng sẽ được quản lý trong bước tiếp theo; không tự động suy đoán khả năng tương thích.</p><div className="admin-empty-state"><strong>Chưa có sản phẩm liên quan</strong><p>Có thể bổ sung sau khi sản phẩm đã được lưu.</p></div></section>
      <section className="admin-editor-section" id="seo"><h2>SEO và hiển thị</h2><p className="admin-editor-section__intro">Các cờ hiển thị là lựa chọn thủ công. Chỉ trạng thái xuất bản mới quyết định sản phẩm có xuất hiện trên cửa hàng.</p><div className="admin-form-grid"><label className="admin-field__checkbox"><input type="checkbox" checked={product.data_verified} onChange={(event) => updateProduct({ data_verified: event.target.checked })} /> Tôi đã kiểm tra thông tin sản phẩm</label><label className="admin-field__checkbox"><input type="checkbox" checked={product.is_featured} onChange={(event) => updateProduct({ is_featured: event.target.checked })} /> Sản phẩm nổi bật</label><label className="admin-field__checkbox"><input type="checkbox" checked={product.is_new} onChange={(event) => updateProduct({ is_new: event.target.checked })} /> Sản phẩm mới</label><label className="admin-field__checkbox"><input type="checkbox" checked={product.is_bestseller} onChange={(event) => updateProduct({ is_bestseller: event.target.checked })} /> Bán chạy</label><div className="admin-field admin-field--full"><label htmlFor="auth-evidence">Bằng chứng nguồn hàng (khi xác minh chính hãng)</label><input id="auth-evidence" value={product.genuineness_evidence ?? ""} onChange={(event) => updateProduct({ genuineness_evidence: event.target.value })} placeholder="Nhà phân phối, hóa đơn hoặc liên kết xác minh" /></div></div></section>
    </div><aside className="admin-checklist"><div className="admin-side-card"><h2>Mức độ sẵn sàng</h2><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 11 }}><span>{complete}/{ready.length} mục bắt buộc</span><strong>{ready.length ? Math.round((complete / ready.length) * 100) : 0}%</strong></div><div className="admin-progress"><span style={{ width: `${ready.length ? (complete / ready.length) * 100 : 0}%` }} /></div><ul className="admin-ready-list">{ready.map(([label, value, section]) => <li key={label} className={value ? "is-ready" : ""}><Icon name={value ? "check" : "close"} size={14} /><a href={`#${section}`}>{label}</a></li>)}</ul></div><div className="admin-side-card"><h2>Trạng thái</h2><span className={`admin-status admin-status--${product.status}`}>{product.status === "active" ? "Đang bán" : product.status === "hidden" ? "Đã ẩn" : "Bản nháp"}</span><p className="admin-muted" style={{ marginTop: 10 }}>Lưu thay đổi không tự động xuất bản sản phẩm.</p></div></aside></div>
  </>;
}
