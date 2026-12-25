"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import type { Product } from "@/data/storefront";
import { Icon } from "@/components/ui/icon";
import { addCartItems, quantityError, type CartItem } from "@/lib/pricing";
import { useRouter } from "nextjs-toploader/app";
import { createBrowserSupabase } from "@/lib/supabase/client";
import {
  CART_KEY,
  CHECKOUT_KEY,
  completeCart,
  restoreCart,
  restoreCheckout,
  sameFavoriteProduct,
  selectionError,
  serializeCart,
  serializeCheckout,
  type CheckoutSession,
  type MockOrder,
} from "@/lib/shopping";

import { VoucherDialog, vouchersQueryKey } from "@/components/shopping/voucher-list";
import { ShoppingPanel } from "@/components/shopping/shopping-panel";
import {
  registerShoppingProducts,
  resolveShoppingProduct,
} from "@/lib/shopping-catalog";

export type ShoppingPanelState =
  | "cart"
  | "favorites"
  | { type: "vouchers"; returnFocusTo: HTMLElement | null }
  | { type: "preview" | "add-to-cart"; product: Product }
  | null;
type StorefrontState = {
  fixture: boolean;
  orderProofs: Record<string, string>;
  saveAccessProof: (code: string, proof: string) => void;
  completeOrder: (
    session: CheckoutSession,
    accepted: { variantId: string; quantity: number }[],
  ) => void;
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
const favoritesQueryKey = ["storefront", "favorites"] as const;
type FavoriteMutation = { product: Product; remove: boolean };
export function useStorefront() {
  const value = useContext(StorefrontContext);
  if (!value)
    throw new Error("Storefront controls require StorefrontInteractions");
  return value;
}
export function StorefrontInteractions({
  children,
  fixture = false,
}: {
  children: ReactNode;
  fixture?: boolean;
}) {
  const [orderProofs, setOrderProofs] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [checkoutSession, setCheckoutSession] =
    useState<CheckoutSession | null>(null);
  const [orders, setOrders] = useState<MockOrder[]>([]);
  const ordersRef = useRef<MockOrder[]>([]);
  const [toast, setToast] = useState("");
  const [undoItems, setUndoItems] = useState<CartItem[]>([]);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error) => setToast(error.message),
        }),
      }),
  );
  const { data: favorites = [] } = useQuery(
    {
      queryKey: favoritesQueryKey,
      queryFn: async ({ signal }): Promise<Product[]> => {
        const response = await fetch("/api/favorites", {
          cache: "no-store",
          signal,
        });
        if (response.status === 401) return [];
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Không thể tải yêu thích.");
        return data.products;
      },
      enabled: ready && !fixture,
      staleTime: Infinity,
      retry: false,
    },
    queryClient,
  );
  const favoriteMutation = useMutation(
    {
      mutationKey: favoritesQueryKey,
      mutationFn: async ({ product, remove }: FavoriteMutation) => {
        if (fixture) return;
        const response = await fetch("/api/favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: product.databaseId ?? product.id,
            remove,
          }),
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Không thể lưu yêu thích.");
      },
      onMutate: async ({ product, remove }) => {
        await queryClient.cancelQueries({ queryKey: favoritesQueryKey });
        const previous = queryClient
          .getQueryData<Product[]>(favoritesQueryKey)
          ?.find((item) => sameFavoriteProduct(item, product));
        queryClient.setQueryData<Product[]>(
          favoritesQueryKey,
          (current = []) =>
            remove
              ? current.filter((item) => !sameFavoriteProduct(item, product))
              : [...current, product],
        );
        return { previous };
      },
      onError: (error, { product }, context) => {
        // Restore only this product so other pending likes keep their optimistic state.
        queryClient.setQueryData<Product[]>(
          favoritesQueryKey,
          (current = []) => {
            const remaining = current.filter(
              (item) => !sameFavoriteProduct(item, product),
            );
            return context?.previous
              ? [...remaining, context.previous]
              : remaining;
          },
        );
        setToast(error.message);
      },
      onSettled: () => {
        if (
          !fixture &&
          queryClient.isMutating({ mutationKey: favoritesQueryKey }) === 1
        )
          return queryClient.invalidateQueries({ queryKey: favoritesQueryKey });
      },
    },
    queryClient,
  );
  const [panel, setPanel] = useState<ShoppingPanelState>(null);
  const router = useRouter();

  useEffect(() => {
    if (fixture) return;
    let previous: string | null | undefined;
    const {
      data: { subscription },
    } = createBrowserSupabase().auth.onAuthStateChange((event, session) => {
      const identity = session?.user.id ?? null;
      if (event === "INITIAL_SESSION") {
        previous = identity;
        return;
      }
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" &&
          previous !== undefined &&
          previous !== identity)
      ) {
        void queryClient.cancelQueries({ queryKey: favoritesQueryKey });
        queryClient.setQueryData(favoritesQueryKey, []);
        void queryClient.cancelQueries({ queryKey: vouchersQueryKey });
        queryClient.setQueryData(vouchersQueryKey, []);
        setPanel(null);
        // Also handles a different tab switching accounts. A reload discards private
        // route/form state; the cart stores only public variant IDs and quantities.
        window.location.replace(
          event === "SIGNED_OUT" ? "/" : window.location.href,
        );
      }
      previous = identity;
    });
    return () => subscription.unsubscribe();
  }, [fixture, queryClient]);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        if (fixture) {
          const { productDetailFixtures } =
            await import("@/data/product-detail/fixtures");
          const { purchaseProduct } = await import("@/lib/product-detail");
          registerShoppingProducts(
            productDetailFixtures.flatMap((p) =>
              p.variants?.length
                ? p.variants.map((v) => purchaseProduct(p, v))
                : [purchaseProduct(p)],
            ),
          );
        } else {
          // Persistence contains variant references and quantities only. Refresh every reference from RLS data.
          const cartRaw = localStorage.getItem(CART_KEY);
          const checkoutRaw = sessionStorage.getItem(CHECKOUT_KEY);
          const refs: string[] = [];
          let checkoutCart: string | null = null;
          try {
            checkoutCart = checkoutRaw ? JSON.parse(checkoutRaw)?.cart : null;
          } catch {}
          for (const raw of [cartRaw, checkoutCart]) {
            try {
              for (const line of JSON.parse(raw ?? "null")?.lines ?? [])
                if (typeof line?.id === "string") refs.push(line.id);
            } catch {}
          }
          if (refs.length) {
            const response = await fetch("/api/cart/resolve", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ids: [...new Set(refs)]
                  .filter((id) => /^[-a-f0-9]{36}$/i.test(id))
                  .slice(0, 100),
              }),
              cache: "no-store",
            });
            if (!response.ok)
              throw new Error(
                "Không thể tải giỏ hàng từ cơ sở dữ liệu. Lựa chọn đã lưu vẫn được giữ; hãy tải lại trang.",
              );
            const data = await response.json();
            registerShoppingProducts(data.products);
            const loaded = new Set<string>(
              data.products.map((p: Product) => p.id),
            );
            registerShoppingProducts(
              [...new Set(refs)]
                .filter((id) => !loaded.has(id))
                .map((id) => ({
                  id,
                  variantId: /^[-a-f0-9]{36}$/i.test(id) ? id : undefined,
                  name: "Sản phẩm không còn khả dụng",
                  brand: "",
                  sku: id,
                  category: "Mạch & Module",
                  price: 0,
                  image: "",
                  sourceUrl: "",
                  stock: 0,
                  availability: "out-of-stock",
                  art: "controller",
                })),
            );
          }
        }
        if (!active) return;
        const restored = restoreCart(localStorage.getItem(CART_KEY));
        cartRef.current = restored;
        setCart(restored);
        setCheckoutSession(
          restoreCheckout(sessionStorage.getItem(CHECKOUT_KEY)),
        );
        if (fixture) {
          const { readMockOrders } =
            await import("@/lib/mock-shopping-service");
          const saved = readMockOrders();
          ordersRef.current = saved;
          setOrders(saved);
        }
        setReady(true);
      } catch (error) {
        if (active)
          setToast(
            error instanceof Error
              ? error.message
              : "Không thể khôi phục giỏ hàng. Hãy tải lại trang.",
          );
      }
    }
    void restore();
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY || event.key === null) {
        void restore();
      }
      if (fixture && event.key === "machmo.orders.v1") {
        void import("@/lib/mock-shopping-service").then(
          ({ readMockOrders }) => {
            const restored = readMockOrders();
            ordersRef.current = restored;
            setOrders(restored);
          },
        );
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [fixture]);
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
    registerShoppingProducts(items.map((i) => i.product));
    const canonical = items.map((item) => ({
      ...item,
      product:
        resolveShoppingProduct(item.product.variantId ?? item.product.id) ??
        item.product,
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
    const reference = { ...product, id: product.variantId ?? product.id };
    registerShoppingProducts([reference]);
    saveSession({
      source: "buy_now",
      items: [{ product: reference, quantity }],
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
    if (fixture)
      void import("@/lib/mock-shopping-service").then(
        ({ persistMockOrders }) => {
          if (!persistMockOrders(next))
            setToast("Đơn mẫu chỉ được giữ trong phiên này.");
        },
      );
  };
  return (
    <QueryClientProvider client={queryClient}>
      <StorefrontContext
        value={{
          fixture,
          orderProofs,
          saveAccessProof: (code, proof) =>
            setOrderProofs((current) => ({ ...current, [code]: proof })),
          completeOrder: (session, accepted) => {
            const confirmed = {
              ...session,
              items: accepted.flatMap((line) => {
                const original = session.items.find(
                  (i) =>
                    (i.product.variantId ?? i.product.id) === line.variantId,
                );
                return original
                  ? [{ ...original, quantity: line.quantity }]
                  : [];
              }),
            };
            commitCart(completeCart(cartRef.current, confirmed));
            saveSession(null);
          },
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
          toggleFavorite: (product) => {
            if (
              queryClient.isMutating({
                mutationKey: favoritesQueryKey,
                predicate: (mutation) =>
                  sameFavoriteProduct(
                    (mutation.state.variables as FavoriteMutation).product,
                    product,
                  ),
              })
            )
              return;
            const current =
              queryClient.getQueryData<Product[]>(favoritesQueryKey) ?? [];
            favoriteMutation.mutate({
              product,
              remove: current.some((item) =>
                sameFavoriteProduct(item, product),
              ),
            });
          },
          openPanel: setPanel,
        }}
      >
        {children}
        {panel && typeof panel === "object" && panel.type === "vouchers" ? (
          <VoucherDialog onClose={() => setPanel(null)} returnFocusTo={panel.returnFocusTo} />
        ) : panel ? (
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
                  if (addItems(items))
                    setToast("Đã khôi phục sản phẩm vào giỏ.");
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
    </QueryClientProvider>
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
export function HeaderActions({ account }: { account: ReactNode }) {
  const { cart, favorites, openPanel } = useStorefront();
  const quantity = cart.reduce(
    (sum, item) => sum + Math.max(0, item.quantity || 0),
    0,
  );
  return (
    <div className="header-actions">
      {account}
      <button
        aria-label={`Yêu thích ${favorites.length} sản phẩm`}
        className="header-action"
        onClick={() => openPanel("favorites")}
        type="button"
      >
        <span className="header-action__icon">
          <Icon name="heart" size={24} />
        </span>
        {/* <small>Yêu thích</small> */}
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
          <Icon name="shopping-bag" size={24} />
        </span>
        {/* <small>Giỏ hàng</small> */}
        <b className="header-action__count" aria-live="polite">
          {quantity}
        </b>
      </button>
    </div>
  );
}
