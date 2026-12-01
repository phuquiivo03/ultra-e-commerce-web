"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/data/storefront";
import { currency } from "@/lib/format";
import { Icon } from "@/components/ui/icon";

type CartItem = { product: Product; quantity: number };
type Panel =
  | "cart"
  | "favorites"
  | { type: "preview" | "add-to-cart"; product: Product }
  | null;
type StorefrontState = {
  cart: CartItem[];
  favorites: Product[];
  requestAddToCart: (product: Product) => void;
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
  const [cart, setCart] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const currentDialog = dialog.current;
    if (!currentDialog) return;
    if (panel) {
      if (!currentDialog.open) currentDialog.showModal();
      if (typeof panel === "object" && panel.type === "add-to-cart") {
        const input = currentDialog.querySelector<HTMLInputElement>(
          'input[name="quantity"]',
        );
        input?.focus();
        input?.select();
      } else {
        currentDialog.querySelector<HTMLButtonElement>("button")?.focus();
      }
    } else if (currentDialog.open) {
      currentDialog.close();
    }
  }, [panel]);

  const requestAddToCart = (product: Product) => {
    if (product.availability === "out-of-stock" || product.stock === 0) return;
    setPanel({ type: "add-to-cart", product });
  };
  const addToCart = (product: Product, quantity: number) => {
    if (
      product.availability === "out-of-stock" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    )
      return;
    setCart((current) => {
      const existing = current.find((item) => item.product.id === product.id);
      const nextQuantity = (existing?.quantity ?? 0) + quantity;
      if (
        !Number.isSafeInteger(nextQuantity) ||
        (product.stock !== undefined && nextQuantity > product.stock)
      )
        return current;
      return existing
        ? current.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: nextQuantity }
              : item,
          )
        : [...current, { product, quantity }];
    });
    setPanel("cart");
  };
  const removeCartItem = (productId: string) =>
    setCart((current) =>
      current.filter((item) => item.product.id !== productId),
    );
  const toggleFavorite = (product: Product) =>
    setFavorites((current) => toggleProduct(current, product));
  const product = typeof panel === "object" ? panel?.product : null;
  const selectingQuantity =
    typeof panel === "object" && panel?.type === "add-to-cart";
  const items =
    panel === "cart"
      ? cart
      : favorites.map((item) => ({ product: item, quantity: 1 }));
  const title = selectingQuantity
    ? "Chọn số lượng"
    : product
      ? product.name
      : panel === "cart"
        ? "Giỏ hàng của bạn"
        : "Sản phẩm yêu thích";

  return (
    <StorefrontContext
      value={{
        cart,
        favorites,
        requestAddToCart,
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
            {selectingQuantity ? (
              <h3 className="shopping-dialog__product-name">{product.name}</h3>
            ) : null}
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
            {selectingQuantity ? (
              <AddToCartForm
                key={product.id}
                product={product}
                existingQuantity={
                  cart.find((item) => item.product.id === product.id)
                    ?.quantity ?? 0
                }
                onConfirm={(quantity) => addToCart(product, quantity)}
                onCancel={() => setPanel(null)}
              />
            ) : (
              <>
                <p>
                  Liên hệ hỗ trợ kỹ thuật để xác nhận phiên bản và tình trạng
                  hàng.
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
                  Xem nguồn trên Hshop.vn{" "}
                  <Icon name="arrow-up-right" size={16} />
                </a>
              </>
            )}
          </div>
        ) : items.length ? (
          <>
            <p className="shopping-dialog__note">
              Các sản phẩm bạn đã chọn trong phiên này.
            </p>
            <ul className="shopping-dialog__items">
              {items.map(({ product: item, quantity }) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.name}</strong>
                    <small>{currency.format(item.price)}</small>
                    {panel === "cart" ? (
                      <small>
                        Số lượng: {quantity} · Thành tiền:{" "}
                        {currency.format(item.price * quantity)}
                      </small>
                    ) : null}
                  </span>
                  <button
                    aria-label={`Bỏ ${item.name}`}
                    className="icon-button"
                    onClick={() =>
                      panel === "cart"
                        ? removeCartItem(item.id)
                        : toggleFavorite(item)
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
                    cart.reduce(
                      (sum, item) => sum + item.product.price * item.quantity,
                      0,
                    ),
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
        {!selectingQuantity ? (
          <button
            className="button button--primary shopping-dialog__continue"
            onClick={() => setPanel(null)}
            type="button"
          >
            Tiếp tục khám phá <Icon name="arrow-right" size={17} />
          </button>
        ) : null}
      </dialog>
    </StorefrontContext>
  );
}

function AddToCartForm({
  product,
  existingQuantity,
  onConfirm,
  onCancel,
}: {
  product: Product;
  existingQuantity: number;
  onConfirm: (quantity: number) => void;
  onCancel: () => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const selectedQuantity = Number(quantity);
  const availableQuantity = Math.max(
    0,
    (product.stock ?? Number.MAX_SAFE_INTEGER) - existingQuantity,
  );
  const validQuantity =
    Number.isSafeInteger(selectedQuantity) &&
    selectedQuantity >= 1 &&
    selectedQuantity <= availableQuantity;
  const error =
    availableQuantity === 0
      ? "Bạn đã chọn hết số lượng còn trong kho."
      : !Number.isSafeInteger(selectedQuantity) || selectedQuantity < 1
        ? "Vui lòng nhập số lượng nguyên từ 1 trở lên."
        : selectedQuantity > availableQuantity
          ? `Bạn có thể thêm tối đa ${availableQuantity} sản phẩm.`
          : "";

  return (
    <form
      className="cart-quantity"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (validQuantity) onConfirm(selectedQuantity);
      }}
    >
      <label className="cart-quantity__label" htmlFor={inputId}>
        Số lượng
      </label>
      <div className="cart-quantity__selector">
        <button
          aria-label="Giảm số lượng"
          className="icon-button"
          disabled={!validQuantity || selectedQuantity <= 1}
          onClick={() => setQuantity(String(selectedQuantity - 1))}
          type="button"
        >
          <Icon name="minus" size={18} />
        </button>
        <input
          aria-describedby={hintId}
          aria-invalid={!validQuantity}
          id={inputId}
          inputMode="numeric"
          max={availableQuantity}
          min={1}
          name="quantity"
          onChange={(event) => setQuantity(event.target.value)}
          required
          step={1}
          type="number"
          value={quantity}
        />
        <button
          aria-label="Tăng số lượng"
          className="icon-button"
          disabled={!validQuantity || selectedQuantity >= availableQuantity}
          onClick={() => setQuantity(String(selectedQuantity + 1))}
          type="button"
        >
          <Icon name="plus" size={18} />
        </button>
      </div>
      <p aria-live="polite" className="cart-quantity__hint" id={hintId}>
        {error ||
          (existingQuantity > 0
            ? `Đã có ${existingQuantity} sản phẩm trong giỏ. Số lượng này sẽ được cộng thêm.`
            : "Chọn số lượng rồi xác nhận để thêm vào giỏ hàng.")}
      </p>
      <p className="cart-quantity__total">
        Thành tiền
        <strong aria-live="polite">
          {currency.format(
            validQuantity ? product.price * selectedQuantity : 0,
          )}
        </strong>
      </p>
      <div className="cart-quantity__actions">
        <button
          className="button cart-quantity__cancel"
          onClick={onCancel}
          type="button"
        >
          Hủy
        </button>
        <button
          className="button button--primary"
          disabled={!validQuantity}
          type="submit"
        >
          Thêm vào giỏ <Icon name="shopping-bag" size={17} />
        </button>
      </div>
    </form>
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
      onClick={() => openPanel({ type: "preview", product })}
      type="button"
    >
      {children}
    </button>
  );
}

export function HeaderActions() {
  const { cart, favorites, openPanel } = useStorefront();
  const cartQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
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
        aria-label={`Giỏ hàng ${cartQuantity} sản phẩm`}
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
          {cartQuantity}
        </b>
      </button>
    </div>
  );
}
