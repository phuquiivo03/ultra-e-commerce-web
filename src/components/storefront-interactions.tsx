"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/data/storefront";
import { currency } from "@/lib/format";
import { Icon } from "@/components/ui/icon";

type Panel = "cart" | "favorites" | Product | null;
type StorefrontState = {
  cart: Product[];
  favorites: Product[];
  toggleCart: (product: Product) => void;
  toggleFavorite: (product: Product) => void;
  openPanel: (panel: Panel) => void;
};

const StorefrontContext = createContext<StorefrontState | null>(null);

export function useStorefront() {
  const value = useContext(StorefrontContext);
  if (!value)
    throw new Error("Storefront controls require StorefrontInteractions");
  return value;
}

function toggleProduct(current: Product[], product: Product) {
  return current.some((item) => item.id === product.id)
    ? current.filter((item) => item.id !== product.id)
    : [...current, product];
}

export function StorefrontInteractions({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Product[]>([]);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);

  const toggleCart = (product: Product) =>
    setCart((current) => toggleProduct(current, product));
  const toggleFavorite = (product: Product) =>
    setFavorites((current) => toggleProduct(current, product));
  const product = typeof panel === "object" ? panel : null;
  const items = panel === "cart" ? cart : favorites;
  const title = product
    ? product.name
    : panel === "cart"
      ? "Giỏ hàng của bạn"
      : "Sản phẩm yêu thích";

  return (
    <StorefrontContext
      value={{
        cart,
        favorites,
        toggleCart,
        toggleFavorite,
        openPanel: setPanel,
      }}
    >
      {children}
      <dialog
        aria-labelledby="shopping-dialog-title"
        className="shopping-dialog"
        onCancel={() => setPanel(null)}
        onClose={() => setPanel(null)}
        ref={dialog}
      >
        <div className="shopping-dialog__heading">
          <h2 id="shopping-dialog-title">{title}</h2>
          <button
            aria-label="Đóng"
            className="icon-button"
            onClick={() => setPanel(null)}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>
        {product ? (
          <div className="shopping-dialog__product">
            <p className="eyebrow">
              {product.brand} · {product.category}
            </p>
            {product.sku ? <p>Mã sản phẩm: {product.sku}</p> : null}
            {product.specifications?.length ? (
              <ul>
                {product.specifications.map((specification) => (
                  <li key={specification}>{specification}</li>
                ))}
              </ul>
            ) : null}
            <strong className="product-card__price">
              {currency.format(product.price)}
            </strong>
            {product.availability ? (
              <p>
                {product.availability === "in-stock" ? "Còn hàng" : "Hết hàng"}
              </p>
            ) : null}
            <p>
              Liên hệ hỗ trợ kỹ thuật để xác nhận phiên bản và tình trạng hàng.
            </p>
            <a className="text-link" href="tel:02866704455">
              <Icon name="headphones" size={18} />
              028 6670 4455
            </a>
            <a
              className="text-link"
              href={product.sourceUrl}
              rel="noreferrer"
              target="_blank"
            >
              Xem nguồn trên Hshop.vn <Icon name="arrow-up-right" size={16} />
            </a>
          </div>
        ) : items.length ? (
          <>
            <p className="shopping-dialog__note">
              Các sản phẩm bạn đã chọn trong phiên này.
            </p>
            <ul className="shopping-dialog__items">
              {items.map((item) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.name}</strong>
                    <small>{currency.format(item.price)}</small>
                  </span>
                  <button
                    aria-label={`Bỏ ${item.name}`}
                    className="icon-button"
                    onClick={() =>
                      panel === "cart" ? toggleCart(item) : toggleFavorite(item)
                    }
                    type="button"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </li>
              ))}
            </ul>
            {panel === "cart" ? (
              <p className="shopping-dialog__total">
                Tạm tính{" "}
                <strong>
                  {currency.format(
                    items.reduce((sum, item) => sum + item.price, 0),
                  )}
                </strong>
              </p>
            ) : null}
          </>
        ) : (
          <p className="shopping-dialog__empty">
            {panel === "cart"
              ? "Giỏ hàng chưa có sản phẩm. Khám phá linh kiện cho dự án của bạn."
              : "Lưu những linh kiện bạn quan tâm bằng nút trái tim trên mỗi sản phẩm."}
          </p>
        )}
        <button
          className="button button--primary shopping-dialog__continue"
          onClick={() => setPanel(null)}
          type="button"
        >
          Tiếp tục khám phá <Icon name="arrow-right" size={17} />
        </button>
      </dialog>
    </StorefrontContext>
  );
}

export function ProductPreviewButton({
  product,
  children,
  className,
}: {
  product: Product;
  children: ReactNode;
  className: string;
}) {
  const { openPanel } = useStorefront();
  return (
    <button
      aria-label={`Xem ${product.name}`}
      className={className}
      onClick={() => openPanel(product)}
      type="button"
    >
      {children}
    </button>
  );
}

export function HeaderActions() {
  const { cart, favorites, openPanel } = useStorefront();
  return (
    <div className="header-actions">
      <a
        aria-label="Tài khoản và hỗ trợ"
        className="header-action header-action--account"
        href="#footer"
      >
        <span className="header-action__icon">
          <Icon name="user" size={21} />
        </span>
        <small>Tài khoản</small>
      </a>
      <button
        aria-label={`Yêu thích ${favorites.length} sản phẩm`}
        className="header-action"
        onClick={() => openPanel("favorites")}
        type="button"
      >
        <span className="header-action__icon">
          <Icon name="heart" size={21} />
        </span>
        <small>Yêu thích</small>{" "}
        {favorites.length ? (
          <b className="header-action__count">{favorites.length}</b>
        ) : null}
      </button>
      <button
        aria-label={`Giỏ hàng ${cart.length} sản phẩm`}
        className="header-action header-action--cart"
        id="gio-hang"
        onClick={() => openPanel("cart")}
        type="button"
      >
        <span className="header-action__icon">
          <Icon name="shopping-bag" size={21} />
        </span>
        <small>Giỏ hàng</small>{" "}
        <b className="header-action__count" aria-live="polite">
          {cart.length}
        </b>
      </button>
    </div>
  );
}
