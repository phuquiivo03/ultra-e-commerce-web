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
import { QuantitySelector } from "@/components/quantity-selector";
import {
  addCartItems,
  lineTotal,
  quantityError,
  unitPrice,
  type CartItem,
} from "@/lib/pricing";
import { useRouter } from "next/navigation";

type Panel =
  | "cart"
  | "favorites"
  | { type: "preview" | "add-to-cart"; product: Product }
  | null;
type StorefrontState = {
  cart: CartItem[];
  checkoutSelection: CartItem[];
  addItems: (items: CartItem[]) => boolean;
  buyNow: (product: Product, quantity: number) => boolean;
  notify: (message: string) => void;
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

export function StorefrontInteractions({
  children,
  demo = false,
}: {
  children: ReactNode;
  demo?: boolean;
}) {
  const headingId = useId();
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  const [checkoutSelection, setCheckoutSelection] = useState<CartItem[]>([]);
  const [toast, setToast] = useState("");
  const router = useRouter();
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
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const addItems = (items: CartItem[]) => {
    const result = addCartItems(cartRef.current, items);
    if (!result.ok) {
      setToast(result.error);
      return false;
    }
    cartRef.current = result.cart;
    setCart(result.cart);
    setToast(
      `Đã thêm ${items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm vào giỏ hàng.`,
    );
    return true;
  };
  const addToCart = (product: Product, quantity: number) => {
    if (addItems([{ product, quantity }])) setPanel("cart");
  };
  const buyNow = (product: Product, quantity: number) => {
    const error = quantityError(product, quantity);
    if (error) {
      setToast(error);
      return false;
    }
    setCheckoutSelection([{ product, quantity }]);
    router.push("/checkout");
    return true;
  };
  const removeCartItem = (productId: string) => {
    const next = cartRef.current.filter(
      (item) => item.product.id !== productId,
    );
    cartRef.current = next;
    setCart(next);
  };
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
        checkoutSelection,
        addItems,
        buyNow,
        notify: setToast,
        favorites,
        requestAddToCart,
        toggleFavorite,
        openPanel: setPanel,
      }}
    >
      {children}
      {toast ? (
        <div className="storefront-toast" role="status">
          <Icon name="check" size={18} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Đóng thông báo"
            onClick={() => setToast("")}
            type="button"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      ) : null}
      <dialog
        aria-labelledby={headingId}
        className="shopping-dialog"
        onCancel={() => setPanel(null)}
        onClose={() => setPanel(null)}
        ref={dialog}
      >
        <div className="shopping-dialog__heading">
          <h2 id={headingId}>{title}</h2>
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
              </>
            )}
          </div>
        ) : items.length ? (
          <>
            <p className="shopping-dialog__note">
              {demo
                ? "Giỏ và danh sách yêu thích mẫu, chỉ lưu trong phiên duyệt trang danh mục."
                : "Các sản phẩm bạn đã chọn trong phiên này."}
            </p>
            <ul className="shopping-dialog__items">
              {items.map(({ product: item, quantity }) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {currency.format(unitPrice(item, quantity))} /{" "}
                      {item.sellingUnit ?? "cái"}
                    </small>
                    {panel === "cart" ? (
                      <small>
                        Số lượng: {quantity} · Thành tiền:{" "}
                        {currency.format(lineTotal(item, quantity))}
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
                      (sum, item) =>
                        sum + lineTotal(item.product, item.quantity),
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
  const [quantity, setQuantity] = useState(
    String(product.minimumQuantity ?? 1),
  );
  const selectedQuantity = Number(quantity);
  const availableQuantity = Math.max(
    0,
    (product.stock ?? Number.MAX_SAFE_INTEGER) - existingQuantity,
  );
  const error = quantityError(product, selectedQuantity, existingQuantity);
  const validQuantity = !error;

  return (
    <form
      className="cart-quantity"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (validQuantity) onConfirm(selectedQuantity);
      }}
    >
      <QuantitySelector
        value={quantity}
        onChange={setQuantity}
        minimum={product.minimumQuantity}
        maximum={availableQuantity}
        step={product.quantityStep}
        error={error}
      />
      <p className="cart-quantity__hint">
        {existingQuantity > 0
          ? `Đã có ${existingQuantity} sản phẩm trong giỏ. Số lượng này sẽ được cộng thêm.`
          : "Chọn số lượng rồi xác nhận để thêm vào giỏ hàng."}
      </p>
      <p className="cart-quantity__total">
        Thành tiền
        <strong aria-live="polite">
          {currency.format(
            validQuantity ? lineTotal(product, selectedQuantity) : 0,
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
