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
import { Icon } from "@/components/ui/icon";
import { addCartItems, quantityError, type CartItem } from "@/lib/pricing";
import { useRouter } from "next/navigation";
import {
  CART_KEY,
  CHECKOUT_KEY,
  completeCart,
  restoreCart,
  restoreCheckout,
  selectionError,
  serializeCart,
  serializeCheckout,
  type CheckoutSession,
  type MockOrder,
} from "@/lib/shopping";
import { persistMockOrders, readMockOrders } from "@/lib/mock-shopping-service";
import { ShoppingPanel } from "@/components/shopping/shopping-panel";
import { resolveShoppingProduct } from "@/lib/shopping-catalog";

export type ShoppingPanelState =
  | "cart"
  | "favorites"
  | { type: "preview" | "add-to-cart"; product: Product }
  | null;
type StorefrontState = {
  cart: CartItem[];
  ready: boolean;
  checkoutSelection: CartItem[];
  checkoutSession: CheckoutSession | null;
  orders: MockOrder[];
  addItems: (items: CartItem[]) => boolean;
  updateQuantity: (id: string, quantity: number) => void;
  removeItems: (ids: string[], undo?: boolean) => void;
  selectItems: (ids: string[], selected: boolean) => void;
  beginCheckout: () => boolean;
  buyNow: (product: Product, quantity: number) => boolean;
  finishCheckout: (order: MockOrder, session: CheckoutSession) => void;
  updateOrder: (order: MockOrder) => void;
  notify: (message: string) => void;
  favorites: Product[];
  requestAddToCart: (product: Product) => void;
  toggleFavorite: (product: Product) => void;
  openPanel: (panel: ShoppingPanelState) => void;
};
const StorefrontContext = createContext<StorefrontState | null>(null);
export function useStorefront() {
  const value = useContext(StorefrontContext);
  if (!value)
    throw new Error("Storefront controls require StorefrontInteractions");
  return value;
}
export function StorefrontInteractions({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [checkoutSession, setCheckoutSession] =
    useState<CheckoutSession | null>(null);
  const [orders, setOrders] = useState<MockOrder[]>([]);
  const ordersRef = useRef<MockOrder[]>([]);
  const [toast, setToast] = useState("");
  const [undoItems, setUndoItems] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [panel, setPanel] = useState<ShoppingPanelState>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    // Identical empty server/client render; restore only after hydration.
    queueMicrotask(() => {
      if (!active) return;
      try {
        const restored = restoreCart(localStorage.getItem(CART_KEY));
        cartRef.current = restored;
        setCart(restored);
        setCheckoutSession(
          restoreCheckout(sessionStorage.getItem(CHECKOUT_KEY)),
        );
        const savedOrders = readMockOrders();
        ordersRef.current = savedOrders;
        setOrders(savedOrders);
      } catch {
        setToast(
          "Bộ nhớ trình duyệt không khả dụng. Giỏ hàng chỉ được giữ trong phiên này.",
        );
      }
      setReady(true);
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY || event.key === null) {
        const restored = restoreCart(event.newValue);
        cartRef.current = restored;
        setCart(restored);
      }
      if (event.key === "machmo.orders.v1") {
        const restored = readMockOrders();
        ordersRef.current = restored;
        setOrders(restored);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast("");
      setUndoItems([]);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const commitCart = (next: CartItem[]) => {
    cartRef.current = next;
    setCart(next);
    try {
      localStorage.setItem(CART_KEY, serializeCart(next));
    } catch {
      setToast(
        "Không thể lưu giỏ hàng trên trình duyệt. Giỏ vẫn được giữ trong phiên này.",
      );
    }
  };
  const saveSession = (session: CheckoutSession | null) => {
    setCheckoutSession(session);
    try {
      if (session)
        sessionStorage.setItem(CHECKOUT_KEY, serializeCheckout(session));
      else sessionStorage.removeItem(CHECKOUT_KEY);
    } catch {
      setToast(
        "Lựa chọn thanh toán chỉ được giữ trong phiên này do bộ nhớ không khả dụng.",
      );
    }
  };
  const addItems = (items: CartItem[]) => {
    if (!ready) return false;
    const canonical = items.map((item) => ({
      ...item,
      product: resolveShoppingProduct(item.product.id) ?? item.product,
    }));
    const result = addCartItems(cartRef.current, canonical);
    if (!result.ok) {
      setToast(result.error);
      return false;
    }
    commitCart(result.cart);
    setUndoItems([]);
    setToast(
      `Đã thêm ${items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm vào giỏ hàng.`,
    );
    return true;
  };
  const beginCheckout = () => {
    const items = cartRef.current.filter(
      (item) =>
        item.selected !== false &&
        item.product.stock !== 0 &&
        item.product.availability !== "out-of-stock",
    );
    const error = selectionError(items);
    if (error) {
      setToast(error);
      return false;
    }
    saveSession({ source: "cart", items, id: crypto.randomUUID() });
    setPanel(null);
    router.push("/checkout");
    return true;
  };
  const buyNow = (product: Product, quantity: number) => {
    const error = quantityError(product, quantity);
    if (error) {
      setToast(error);
      return false;
    }
    saveSession({
      source: "buy_now",
      items: [{ product, quantity }],
      id: crypto.randomUUID(),
    });
    router.push("/checkout");
    return true;
  };
  const removeItems = (ids: string[], undo = false) => {
    const removed = cartRef.current.filter((item) =>
      ids.includes(item.product.id),
    );
    commitCart(
      cartRef.current.filter((item) => !ids.includes(item.product.id)),
    );
    setUndoItems(undo ? removed : []);
    setToast(`Đã xóa ${removed.length} loại sản phẩm khỏi giỏ.`);
  };
  const updateOrder = (order: MockOrder) => {
    const next = [
      ...ordersRef.current.filter((item) => item.id !== order.id),
      order,
    ];
    ordersRef.current = next;
    setOrders(next);
    if (!persistMockOrders(next))
      setToast(
        "Đơn mô phỏng chỉ được giữ trong phiên này vì trình duyệt không cho phép lưu.",
      );
  };
  return (
    <StorefrontContext
      value={{
        cart,
        ready,
        checkoutSession,
        checkoutSelection: checkoutSession?.items ?? [],
        orders,
        addItems,
        buyNow,
        beginCheckout,
        removeItems,
        updateOrder,
        updateQuantity: (id, quantity) =>
          commitCart(
            cartRef.current.map((item) =>
              item.product.id === id ? { ...item, quantity } : item,
            ),
          ),
        selectItems: (ids, selected) =>
          commitCart(
            cartRef.current.map((item) =>
              ids.includes(item.product.id) ? { ...item, selected } : item,
            ),
          ),
        finishCheckout: (order, session) => {
          const existing = ordersRef.current.some(
            (item) => item.sessionId === session.id,
          );
          updateOrder(order);
          if (!existing) commitCart(completeCart(cartRef.current, session));
          saveSession(null);
        },
        notify: (message) => {
          setUndoItems([]);
          setToast(message);
        },
        favorites,
        requestAddToCart: (product) => {
          if (product.availability === "out-of-stock" || product.stock === 0)
            return;
          if (product.requiresVariantSelection) {
            if (product.detailHref) router.push(product.detailHref);
            return;
          }
          addItems([{ product, quantity: product.minimumQuantity ?? 1 }]);
        },
        toggleFavorite: (product) =>
          setFavorites((current) =>
            current.some((item) => item.id === product.id)
              ? current.filter((item) => item.id !== product.id)
              : [...current, product],
          ),
        openPanel: setPanel,
      }}
    >
      {children}
      {panel ? (
        <ShoppingPanel panel={panel} onClose={() => setPanel(null)} />
      ) : null}
      {toast ? (
        <div className="storefront-toast" role="status">
          <Icon name="check" size={18} />
          <span>{toast}</span>
          {undoItems.length ? (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                const items = undoItems;
                if (addItems(items)) setToast("Đã khôi phục sản phẩm vào giỏ.");
              }}
            >
              Hoàn tác
            </button>
          ) : null}
          <button
            className="icon-button"
            aria-label="Đóng thông báo"
            onClick={() => {
              setToast("");
              setUndoItems([]);
            }}
            type="button"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      ) : null}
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
      onClick={() => openPanel({ type: "preview", product })}
      type="button"
    >
      {children}
    </button>
  );
}
export function HeaderActions() {
  const { cart, favorites, openPanel } = useStorefront();
  const quantity = cart.reduce(
    (sum, item) => sum + Math.max(0, item.quantity || 0),
    0,
  );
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
        <small>Yêu thích</small>
        {favorites.length ? (
          <b className="header-action__count">{favorites.length}</b>
        ) : null}
      </button>
      <button
        aria-label={`Giỏ hàng ${quantity} sản phẩm`}
        className="header-action header-action--cart"
        id="gio-hang"
        onClick={() => openPanel("cart")}
        type="button"
      >
        <span className="header-action__icon">
          <Icon name="shopping-bag" size={21} />
        </span>
        <small>Giỏ hàng</small>
        <b className="header-action__count" aria-live="polite">
          {quantity}
        </b>
      </button>
    </div>
  );
}
