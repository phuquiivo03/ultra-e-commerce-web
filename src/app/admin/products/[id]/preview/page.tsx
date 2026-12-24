import { ArticleProse } from "@/components/blog/article-prose";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminProduct } from "@/lib/admin/queries";
import { money } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Xem trước sản phẩm | Quản trị VOLT Store", robots: { index: false, follow: false } };

export default async function ProductPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getAdminProduct(id);
  if (!product) notFound();
  const image = product.images[0]?.url;
  return <><div className="admin-preview-banner"><span><strong>Chế độ xem trước quản trị</strong> Nội dung này không được lập chỉ mục và không mở thêm sản phẩm vào giỏ hàng.</span><Link href={`/admin/products/${id}/edit`} className="admin-button admin-button--quiet">Quay lại chỉnh sửa</Link></div><article className="admin-preview"><div className="admin-preview__product"><div>{image ? <img className="admin-preview__image" src={image} alt={product.images[0]?.alt_text ?? product.name} width="700" height="500" /> : <div className="admin-preview__image" style={{ display: "grid", placeItems: "center", color: "#6b7280" }}>Chưa có ảnh</div>}</div><div><span className="admin-eyebrow">{product.brand_name ?? "VOLT Store"} · {product.category_name ?? "CHƯA PHÂN LOẠI"}</span><h1>{product.name}</h1><p className="admin-muted">SKU {product.sku}{product.mpn ? ` · MPN ${product.mpn}` : ""}</p><div className="admin-preview__price">{money(product.price_from)}{product.price_to && product.price_to !== product.price_from ? ` – ${money(product.price_to)}` : ""}</div>{product.short_spec ? <p>{product.short_spec}</p> : null}<div className="admin-preview__specs"><dl>{Object.entries(product.specs).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.join(", ") : String(value)}</dd></div>)}</dl></div></div></div>{product.description_html || product.description ? (
      <section style={{ marginTop: 35, maxWidth: 760 }}>
        <h2>Giới thiệu sản phẩm</h2>
        {product.description_html ? (
          <ArticleProse html={product.description_html} />
        ) : product.description?.split(/\n{2,}/).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </section>
    ) : null}{product.documents.length ? <section style={{ marginTop: 28, maxWidth: 760 }}><h2>Tài liệu kỹ thuật</h2><ul>{product.documents.map((document) => <li key={document.id}><a className="text-link" href={document.url} target="_blank" rel="noreferrer">{document.title}</a> <span className="admin-muted">({document.document_type})</span></li>)}</ul></section> : null}</article></>;
}
