"use client";
import { ProductPrice } from "@/components/product-price";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { ProductDetail } from "@/data/product-detail/types";
import type { Product } from "@/data/storefront";
import { useStorefront } from "@/components/storefront-interactions";
import { QuantitySelector } from "@/components/quantity-selector";
import { Icon } from "@/components/ui/icon";
import { currency } from "@/lib/format";
import {
  availableOption,
  purchaseProduct,
  sectionLinks,
  selectedVariant,
  variantContent,
} from "@/lib/product-detail";
import { lineTotal, quantityError, unitPrice } from "@/lib/pricing";
import { sameFavoriteProduct } from "@/lib/shopping";
import { ProductGallery, TechnicalDiagrams } from "./product-gallery";
import { ProductBuyingGuide } from "./product-buying-guide";
import { ProductSectionNavigation } from "./product-section-navigation";
import { FrequentlyBoughtTogether } from "./frequently-bought-together";
import { CopyButton } from "./copy-button";
import { ProductCardFavorite } from "../product-card-controls";

export function ProductDetailExperience({
  product,
  references,
  description,
  afterTechnical,
  services,
  support,
}: {
  product: ProductDetail;
  references: Product[];
  description: ReactNode;
  afterTechnical: ReactNode;
  services: ReactNode;
  support: ReactNode;
}) {
  const first = product.explicitSelection
    ? undefined
    : product.variants?.find((variant) => variant.stock > 0);
  const [selection, setSelection] = useState<Record<string, string>>(() =>
    first
      ? Object.fromEntries(
          (product.variantDimensions ?? []).map((dimension) => [
            dimension.key,
            first.options?.[dimension.key] ?? first.label,
          ]),
        )
      : {},
  );
  const [quantity, setQuantity] = useState(
    String(product.minimumQuantity ?? 1),
  );
  const [away, setAway] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  const variant = selectedVariant(product, selection);
  const content = variantContent(product, variant);
  const current = purchaseProduct(product, variant);
  const hasVariants = Boolean(product.variants?.length);
  const ready = !hasVariants || Boolean(variant);
  const {
    cart,
    ready: hydrated,
    favorites,
    addItems,
    buyNow,
    toggleFavorite,
  } = useStorefront();
  const existing =
    cart.find((line) => line.product.id === current.id)?.quantity ?? 0;
  const error = !ready
    ? "Chọn đầy đủ cấu hình sản phẩm trước khi mua."
    : quantityError(current, Number(quantity), existing);
  const valid = hydrated && !error;
  const buyValid =
    hydrated && ready && !quantityError(current, Number(quantity));
  const price = unitPrice(current, Number(quantity));
  const sections = sectionLinks(product, content, Boolean(description));
  const [selectedSection, setSelectedSection] = useState(sections[0].id);
  const activeSection = sections.some(({ id }) => id === selectedSection)
    ? selectedSection
    : sections[0].id;
  const hasSpecifications = content.specificationGroups.some((group) => group.rows.length);
  function panelProps(id: string) {
    return {
      id: `product-panel-${id}`,
      role: "tabpanel",
      "aria-labelledby": `product-tab-${id}`,
      hidden: activeSection !== id,
      tabIndex: 0,
    };
  }
  const favorite = favorites.some((item) => sameFavoriteProduct(item, current));
  const accessories = (content.compatibleSlugs ?? []).flatMap((slug) => {
    const item = references.find((reference) =>
      reference.detailHref?.endsWith(`/${slug}`),
    );
    return item ? [item] : [];
  });
  useEffect(() => {
    const primary = controls.current;
    if (!primary) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setAway(!entry.isIntersecting && entry.boundingClientRect.bottom < 0),
      { threshold: 0 },
    );
    observer.observe(primary);
    // IntersectionObserver can miss a jump from below the viewport to above it.
    // A single measurement per animation frame also covers direct hash navigation.
    let frame = 0;
    const syncPrimaryVisibility = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setAway(primary.getBoundingClientRect().bottom < 0);
      });
    };
    window.addEventListener("scroll", syncPrimaryVisibility, { passive: true });
    window.addEventListener("resize", syncPrimaryVisibility);
    syncPrimaryVisibility();
    const footer = document.getElementById("footer");
    const footerObserver = new IntersectionObserver(([entry]) =>
      setFooterVisible(entry.isIntersecting),
    );
    if (footer) footerObserver.observe(footer);
    const viewport = window.visualViewport;
    const onResize = () =>
      setKeyboardOpen(
        Boolean(viewport && window.innerHeight - viewport.height > 150),
      );
    viewport?.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", syncPrimaryVisibility);
      window.removeEventListener("resize", syncPrimaryVisibility);
      footerObserver.disconnect();
      viewport?.removeEventListener("resize", onResize);
    };
  }, []);
  function backToOptions() {
    document.getElementById("purchase-options")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
    document
      .querySelector<HTMLElement>(
        "#purchase-options input, #purchase-options button, #purchase-options select",
      )
      ?.focus({ preventScroll: true });
  }
  const actions = (compact = false) => (
    <>
      <button
        type="button"
        className="button button--light-blue"
        disabled={!valid}
        onClick={() =>
          addItems([{ product: current, quantity: Number(quantity) }])
        }
      >
        <Icon name="shopping-bag" size={17} />
        {compact ? "Thêm vào giỏ" : "Thêm vào giỏ hàng"}
      </button>
      <button
        type="button"
        className="button pdp-buy-now"
        disabled={!buyValid}
        onClick={() => buyNow(current, Number(quantity))}
      >
        Mua ngay <Icon name="arrow-right" size={16} />
      </button>
    </>
  );
  return (
    <>
      <div className="pdp-overview">
        <ProductGallery
          key={variant?.id ?? "base"}
          images={content.images}
          name={product.name}
          art={product.art}
        />
        <div className="pdp-purchase" id="purchase-options">
          <div className="pdp-identity">
            <div>
              <p className="eyebrow pdp-brand">{product.brand}</p>
              <h1>{product.name}</h1>
            </div>
            <ProductCardFavorite product={product} />

          </div>
          {product.chipManufacturer ? (
            <p className="pdp-manufacturer">
              Hãng chip: {product.chipManufacturer}
              {product.boardManufacturer
                ? ` · Hãng board: ${product.boardManufacturer}`
                : " · Sản phẩm dạng module"}
            </p>
          ) : null}
          <div className="pdp-metadata">
            {ready ? (
              <>
                <span>
                  SKU: <b data-testid="product-sku">{content.sku}</b>{" "}
                  <CopyButton text={content.sku} label="Chép SKU" />
                </span>
                {content.mpn ? (
                  <span>
                    MPN: {content.mpn}{" "}
                    <CopyButton text={content.mpn} label="Chép MPN" />
                  </span>
                ) : null}
              </>
            ) : (
              <span>Chọn cấu hình để xem SKU.</span>
            )}
            {/* {product.reviews?.length ? (
              <a href="#danh-gia">
                ★{" "}
                {(
                  product.reviews.reduce(
                    (sum, review) => sum + review.rating,
                    0,
                  ) / product.reviews.length
                ).toFixed(1)}{" "}
                ({product.reviews.length} đánh giá)
              </a>
            ) : (
              <a href="#danh-gia">Chưa có đánh giá</a>
            )} */}
          </div>
          <div className="pdp-price-block">
            <div className="pdp-price">
              <ProductPrice product={current} quantity={Number(quantity)} priceTestId="unit-price" />
              <span>/ {content.sellingUnit ?? "cái"}</span>
              {!ready && product.priceMax ? <small>Giá từ</small> : null}
            </div>
            <p className={`pdp-stock${current.stock === 0 ? " is-empty" : ""}`}>
              <Icon name={current.stock === 0 ? "minus" : "check"} size={15} />
              {!ready
                ? "Chọn cấu hình để xem tồn kho"
                : current.stock === 0
                  ? "Hết hàng"
                  : current.stock !== undefined
                    ? `Còn ${current.stock} ${content.sellingUnit ?? "cái"}${product.demo ? " (mẫu)" : ""}`
                    : `Còn hàng${product.demo ? " (dữ liệu mẫu)" : ""}`}
            </p>
          </div>
          {hasVariants ? (
            <div className="pdp-variants">
              {product.variantDimensions?.map((dimension) => (
                <fieldset key={dimension.key}>
                  <legend>
                    {dimension.label}{" "}
                    <span>{selection[dimension.key] ?? "Chưa chọn"}</span>
                  </legend>
                  {dimension.options.length > 8 ? (
                    <select
                      aria-label={dimension.label}
                      value={selection[dimension.key] ?? ""}
                      onChange={(event) =>
                        setSelection((previous) => ({
                          ...previous,
                          [dimension.key]: event.target.value,
                        }))
                      }
                    >
                      <option value="">
                        Chọn {dimension.label.toLocaleLowerCase("vi")}
                      </option>
                      {dimension.options.map((option) => (
                        <option
                          value={option}
                          key={option}
                          disabled={
                            !availableOption(
                              product,
                              selection,
                              dimension.key,
                              option,
                            )
                          }
                        >
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="pdp-variant-options">
                      {dimension.options.map((option) => (
                        <label key={option}>
                          <input
                            type="radio"
                            name={`variant-${dimension.key}`}
                            value={option}
                            checked={selection[dimension.key] === option}
                            disabled={
                              !availableOption(
                                product,
                                selection,
                                dimension.key,
                                option,
                              )
                            }
                            onChange={() =>
                              setSelection((previous) => ({
                                ...previous,
                                [dimension.key]: option,
                              }))
                            }
                          />
                          <span>
                            {option}
                            {selection[dimension.key] === option ? (
                              <Icon name="check" size={13} />
                            ) : null}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              ))}
            </div>
          ) : null}
          {content.keySpecifications.length ? (
            <div className="pdp-key-specs">
              <div className="pdp-heading-row">
                <h2>Thông số nổi bật</h2>
                {hasSpecifications ? (
                  <a
                    href="#thong-so"
                    onClick={() => flushSync(() => setSelectedSection("gioi-thieu"))}
                  >
                    Xem đầy đủ ↓
                  </a>
                ) : null}
              </div>
              <dl>
                {content.keySpecifications.map((spec) => (
                  <div key={spec.label}>
                    <dt>{spec.label}</dt>
                    <dd>{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {content.warnings?.length ? (
            <p className="pdp-warning pdp-warning--compact">
              <Icon name="shield-check" size={17} />
              <span>{content.warnings[0]}</span>
            </p>
          ) : null}
          {ready && current.pricingTiers?.length ? (
            <div className="pdp-tier-prices">
              <h2>Giá theo số lượng</h2>
              <table>
                <caption className="visually-hidden">
                  Đơn giá theo số lượng cấu hình đã chọn
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Số lượng</th>
                    <th scope="col">
                      Đơn giá / {content.sellingUnit ?? "cái"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      minimum: current.minimumQuantity ?? 1,
                      price: current.price,
                      originalPrice: current.originalPrice,
                    },
                    ...current.pricingTiers,
                  ]
                    .filter(
                      (tier, index, tiers) =>
                        !tiers
                          .slice(index + 1)
                          .some((other) => other.minimum === tier.minimum),
                    )
                    .map((tier, index, tiers) => (
                      <tr
                        key={tier.minimum}
                        aria-current={
                          Number(quantity) >= tier.minimum &&
                          (!tiers[index + 1] ||
                            Number(quantity) < tiers[index + 1].minimum)
                            ? "true"
                            : undefined
                        }
                      >
                        <td>
                          {tier.minimum}
                          {tiers[index + 1]
                            ? `–${tiers[index + 1].minimum - 1}`
                            : "+"}
                        </td>
                        <td><ProductPrice product={tier} /></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="pdp-quantity-row">
            <QuantitySelector
              value={quantity}
              onChange={setQuantity}
              minimum={current.minimumQuantity}
              step={current.quantityStep}
              maximum={Math.max(
                0,
                (current.stock ?? Number.MAX_SAFE_INTEGER) - existing,
              )}
              error={error}
            />
            <div className="pdp-subtotal">
              <span>Tạm tính</span>
              <strong data-testid="subtotal" aria-live="polite">
                {valid
                  ? currency.format(lineTotal(current, Number(quantity)))
                  : "—"}
              </strong>
            </div>
          </div>
          {current.minimumQuantity && current.minimumQuantity > 1 ? (
            <p className="pdp-muted">
              Tối thiểu {current.minimumQuantity} {content.sellingUnit}; tăng
              mỗi {current.quantityStep ?? 1} {content.sellingUnit}. Số lượng
              mua tính theo {content.sellingUnit}, không theo gói.
            </p>
          ) : null}
          {valid && price < current.price ? (
            <p className="pdp-savings">
              Tiết kiệm{" "}
              {currency.format((current.price - price) * Number(quantity))} theo
              số lượng đã chọn.
            </p>
          ) : null}
          <div className="pdp-purchase-actions" ref={controls}>
            {actions()}
          </div>
          <p className="pdp-purchase-note">
            <Icon name="shield-check" size={14} /> Giao diện thử nghiệm · chưa
            phát sinh đơn hàng hoặc thanh toán
          </p>
        </div>
      </div>
      {services}
      {accessories.length && ready ? (
        <FrequentlyBoughtTogether
          key={current.id}
          main={current}
          accessories={accessories}
          mainQuantity={quantity}
          onMainQuantity={setQuantity}
          ready={ready}
        />
      ) : null}
      <ProductSectionNavigation
        sections={sections}
        active={activeSection}
        onSelect={setSelectedSection}
      />
      <div className="pdp-information-layout">
        <div className="pdp-information">
          {sections.some(({ id }) => id === "gioi-thieu") ? (
            <div {...panelProps("gioi-thieu")}>
              {description}
              {content.packageContents.length ? (
                <section
                  className="pdp-section"
                  id="dong-goi"
                  aria-labelledby="package-title"
                >
                  <h2 id="package-title">Sản phẩm bao gồm</h2>
                  <ul className="pdp-package">
                    {content.packageContents.map((item) => (
                      <li key={item}>
                        <Icon name="check" size={16} />
                        {item}
                      </li>
                    ))}
                  </ul>
                  {content.excludedItems?.length ? (
                    <>
                      <h3>Không bao gồm</h3>
                      <ul>
                        {content.excludedItems.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </section>
              ) : null}
              {hasSpecifications ? (
                <section
                  className="pdp-section"
                  id="thong-so"
                  aria-labelledby="specifications-title"
                >
                  <div className="pdp-heading-row">
                    <h2 id="specifications-title">Thông số kỹ thuật</h2>
                    <CopyButton
                      text={content.specificationGroups
                        .flatMap((group) => [
                          group.title,
                          ...group.rows.map((row) => `${row.label}: ${row.value}`),
                        ])
                        .join("\n")}
                      label="Chép thông số"
                    />
                  </div>
                  {content.specificationGroups
                    .filter((group) => group.rows.length)
                    .map((group) => (
                      <table className="pdp-spec-table" key={group.title}>
                        <caption>{group.title}</caption>
                        <tbody>
                          {group.rows.map((row) => (
                            <tr key={row.label}>
                              <th scope="row">{row.label}</th>
                              <td>
                                {row.href ? (
                                  <a href={row.href}>{row.value}</a>
                                ) : (
                                  row.value
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}
                </section>
              ) : null}
              {content.warnings?.length ? (
                <section
                  className="pdp-section"
                  id="luu-y"
                  aria-labelledby="warnings-title"
                >
                  <h2 id="warnings-title">Lưu ý kỹ thuật</h2>
                  <div className="pdp-warning">
                    <Icon name="shield-check" />
                    <ul>
                      {content.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}
          <div {...panelProps("huong-dan-mua-hang")}>
            <ProductBuyingGuide />
          </div>
          {content.diagrams?.length ? (
            <div {...panelProps("so-do")}>
              <section
                className="pdp-section"
                id="so-do"
                aria-labelledby="diagrams-title"
              >
                <h2 id="diagrams-title">Sơ đồ chân và kết nối</h2>
                <p className="pdp-muted">
                  Sơ đồ minh họa theo tín hiệu. Phóng lớn để đọc; xác nhận
                  datasheet và nhãn chân thực tế trước khi đấu nối.
                </p>
                <TechnicalDiagrams diagrams={content.diagrams} />
              </section>
            </div>
          ) : null}
          {content.documents?.length ? (
            <div {...panelProps("tai-lieu")}>
              <section
                className="pdp-section"
                id="tai-lieu"
                aria-labelledby="documents-title"
              >
                <h2 id="documents-title">Tài liệu và tài nguyên</h2>
                <div className="pdp-resources">
                  {content.documents.map((document) => (
                    <article key={document.title}>
                      <span className="pdp-filetype">{document.format}</span>
                      <div>
                        <h3>{document.title}</h3>
                        <p>{document.description}</p>
                        <small>
                          {document.source}
                          {document.revision ? ` · ${document.revision}` : ""}
                        </small>
                      </div>
                      <div className="pdp-resource-actions">
                        {document.href ? (
                          <>
                            <a
                              href={document.href}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Xem <Icon name="arrow-up-right" size={13} />
                            </a>
                            {document.download ? (
                              <a href={document.href} download>
                                Tải xuống
                              </a>
                            ) : (
                              <small>Liên kết ngoài</small>
                            )}
                          </>
                        ) : (
                          <span aria-disabled="true">Chưa có tệp</span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          ) : null}
          {product.tutorials?.length ? (
            <div {...panelProps("huong-dan")}>
              <section
                className="pdp-section"
                id="huong-dan"
                aria-labelledby="tutorials-title"
              >
                <h2 id="tutorials-title">Hướng dẫn sử dụng</h2>
                {product.tutorials.map((tutorial) => (
                  <article className="pdp-tutorial" key={tutorial.title}>
                    <h3>{tutorial.title}</h3>
                    <p className="pdp-muted">{tutorial.description}</p>
                    <ol>
                      {tutorial.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {tutorial.code ? (
                      <div className="pdp-code">
                        <div>
                          <span>{tutorial.language}</span>
                          <CopyButton text={tutorial.code} label="Chép mã" />
                        </div>
                        <pre>
                          <code>{tutorial.code}</code>
                        </pre>
                      </div>
                    ) : null}
                  </article>
                ))}
              </section>
            </div>
          ) : null}
          {sections.some(({ id }) => id === "hoi-dap") ? (
            <div {...panelProps("hoi-dap")}>{afterTechnical}</div>
          ) : null}
        </div>
        <aside className="pdp-sidebar">
          <div className="pdp-sidebar__inner">
            {support}
            {away && !footerVisible ? (
              <section className="pdp-sticky-summary" aria-label="Mua nhanh">
                <p className="eyebrow">CẤU HÌNH ĐANG CHỌN</p>
                <h2>{product.name}</h2>
                <p>
                  {variant?.label ??
                    (ready ? "Phiên bản tiêu chuẩn" : "Chưa chọn cấu hình")}
                </p>
                <ProductPrice product={current} quantity={Number(quantity)} />
                <span>/ {content.sellingUnit}</span>
                <QuantitySelector
                  label="Số lượng mua nhanh"
                  value={quantity}
                  onChange={setQuantity}
                  minimum={current.minimumQuantity}
                  step={current.quantityStep}
                  maximum={current.stock}
                  error={error}
                />
                {valid ? (
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() =>
                      addItems([
                        { product: current, quantity: Number(quantity) },
                      ])
                    }
                  >
                    Thêm vào giỏ hàng
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button pdp-secondary"
                    onClick={backToOptions}
                  >
                    Kiểm tra lựa chọn
                  </button>
                )}
              </section>
            ) : null}
          </div>
        </aside>
      </div>
      {away && !footerVisible && !keyboardOpen ? (
        <div
          className="pdp-mobile-purchase"
          aria-label="Thanh mua hàng cố định"
        >
          <div>
            <ProductPrice product={current} quantity={Number(quantity)} />
            <small>
              {variant?.label ?? `${quantity} ${content.sellingUnit}`}
            </small>
          </div>
          {valid ? (
            actions(true)
          ) : (
            <button
              type="button"
              className="button pdp-secondary"
              onClick={backToOptions}
            >
              {current.stock === 0
                ? "Hết hàng · xem lựa chọn"
                : "Chọn cấu hình / số lượng"}
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}
