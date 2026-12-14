"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoginLink } from "@/components/auth/account-menu";
import { normalizeVoucherCode, voucherCodePattern } from "@/lib/vouchers";
import { VoucherList, vouchersQueryKey } from "./voucher-list";
import { useRouter } from "nextjs-toploader/app";
import { useStorefront } from "@/components/storefront-interactions";
import { Icon } from "@/components/ui/icon";
import {
  paymentMethods,
  shippingMethods as fixtureShippingMethods,
  type PaymentMethod,
} from "@/data/shopping/config";
import {
  checkoutTotals,
  couponResult,
  cartSubtotal,
  selectionError,
  validateCheckout,
  type CheckoutFields,
} from "@/lib/shopping";
import { lineTotal } from "@/lib/pricing";
import { currency } from "@/lib/format";
import {
  loadProvinces,
  loadWards,
  provinceCityId,
  shippingRegion,
  type Province,
  type Ward,
} from "@/lib/locations";
import {
  checkoutContext,
  CheckoutRequestError,
  quoteCheckout,
  submitOrder,
  type ShippingMethod,
} from "@/lib/checkout-client";
import { ProductIllustration } from "@/components/product-illustration";

import { PaymentInstructions } from "./payment-instructions";

type Errors = Partial<Record<keyof CheckoutFields, string>>;
const initial: CheckoutFields = {
  name: "",
  phone: "",
  email: "",
  city: "",
  ward: "",
  address: "",
  note: "",
  invoice: false,
  company: "",
  taxId: "",
  invoiceAddress: "",
  invoiceEmail: "",
};
function Field({
  name,
  label,
  value,
  onChange,
  error,
  required = false,
  type = "text",
  autoComplete,
}: {
  name: keyof CheckoutFields;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <div className="checkout-field">
      <label htmlFor={`checkout-${name}`}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={`checkout-${name}`}
        name={name}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        autoComplete={autoComplete}
        maxLength={250}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `error-${name}` : undefined}
      />
      {error ? (
        <p className="field-error" id={`error-${name}`}>
          ! {error}
        </p>
      ) : null}
    </div>
  );
}
export function CheckoutPageClient({
  defaults,
  signedIn = false,
}: {
  signedIn?: boolean;
  defaults?: Pick<CheckoutFields, "name" | "phone" | "email" | "address">;
}) {
  const {
    ready,
    cart,
    checkoutSession,
    orders,
    finishCheckout,
    fixture,
    completeOrder,
    saveAccessProof,
  } = useStorefront();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [enabledPayments, setEnabledPayments] = useState<string[]>(["cod"]);
  const [bankTransferError, setBankTransferError] = useState<string | null>(
    null,
  );
  const [liveShipping, setLiveShipping] = useState<ShippingMethod[]>([]);
  const [testContext, setTestContext] = useState(fixture);
  const [contextReady, setContextReady] = useState(fixture);
  const shippingMethods = fixture ? fixtureShippingMethods : liveShipping;
  const [fields, setFields] = useState<CheckoutFields>(() => ({
    ...initial,
    ...defaults,
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [wardData, setWardData] = useState<{
    provinceCode: number;
    wards: Ward[];
  } | null>(null);
  const location = provinces.find(
    (item) => provinceCityId(item) === fields.city,
  );
  const provinceCode = location?.code;
  const wards =
    wardData && wardData.provinceCode === provinceCode ? wardData.wards : [];
  const wardsLoading =
    provinceCode !== undefined && wardData?.provinceCode !== provinceCode;
  const [shipping, setShipping] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cod");
  const [couponDraft, setCouponDraft] = useState("");
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let active = true;
    loadProvinces()
      .then((data) => {
        if (active) setProvinces(data);
      })
      .catch(() => {
        if (active)
          setErrors((current) => ({
            ...current,
            city: "Không thể tải danh sách tỉnh / thành phố. Hãy tải lại trang.",
          }));
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (provinceCode === undefined) return;
    let active = true;
    loadWards(provinceCode)
      .then((data) => {
        if (active) setWardData({ provinceCode, wards: data });
      })
      .catch(() => {
        if (active) {
          setWardData({ provinceCode, wards: [] });
          setErrors((current) => ({
            ...current,
            ward: "Không thể tải danh sách phường / xã. Hãy chọn lại tỉnh / thành phố.",
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [provinceCode]);
  useEffect(() => {
    if (fixture) return;
    let active = true;
    checkoutContext()
      .then((data) => {
        if (active) {
          setLiveShipping(data.shippingMethods);
          setEnabledPayments(data.paymentMethods);
          setBankTransferError(data.bankTransferError);
          setTestContext(data.test);
          setContextReady(true);
        }
      })
      .catch((error) => {
        if (active) setProblem(error.message);
      });
    return () => {
      active = false;
    };
  }, [fixture]);
  const [submitting, setSubmitting] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const lock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  // Cart checkout is reconciled against the live cart; Buy Now remains independent.
  const items =
    checkoutSession?.items.map((item) =>
      checkoutSession.source === "cart"
        ? (cart.find((line) => line.product.id === item.product.id) ?? {
            ...item,
            quantity: 0,
          })
        : item,
    ) ?? [];
  const stockError = selectionError(items);
  const method = shippingMethods.find(
    (item) =>
      (item.id === shipping || !shipping) &&
      shippingRegion(location, item.regions) !== undefined &&
      Boolean(fields.ward),
  );
  const quoteInput = {
    items: items.map(({ product, quantity }) => ({ variantId: product.variantId ?? product.id, quantity })),
    ...(coupon ? { coupon } : {}),
    ...(method ? { shippingMethodId: method.id, city: shippingRegion(location, method.regions) } : {}),
  };
  const quote = useQuery({
    queryKey: ["checkout", "quote", checkoutSession?.id, signedIn, quoteInput],
    queryFn: ({ signal }) => quoteCheckout(quoteInput, signal),
    enabled: !fixture && ready && contextReady && !stockError,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const totals = quote.data?.quote ?? checkoutTotals(items, method?.fee ?? 0, fixture ? coupon : "");
  const couponError = fixture ? couponResult(coupon, totals.subtotal).error : "";
  const noTransfer = !fixture && method && quote.data?.quote.total === 0;
  const activePayment = noTransfer ? "cod" : payment;

  function selectVoucher(value: string) {
    const code = normalizeVoucherCode(value);
    if (!voucherCodePattern.test(code)) {
      setCouponMessage("Nhập mã voucher hợp lệ.");
      return;
    }
    setCouponMessage("");
    setProblem("");
    setCouponDraft(code);
    if (coupon === code) void quote.refetch();
    setCoupon(code);
  }

  function clearVoucher() {
    setCoupon("");
    setCouponDraft("");
    setProblem("");
    setCouponMessage("Đã gỡ mã giảm giá.");
  }
  function change(name: keyof CheckoutFields, value: string | boolean) {
    setFields((current) => ({
      ...current,
      [name]: value,
      ...(name === "city" ? { ward: "" } : {}),
    }));
    setErrors((current) => ({
      ...current,
      [name]: undefined,
      ...(name === "city" ? { ward: undefined } : {}),
    }));
    if (name === "city")
      setShipping(
        shippingMethods.find(
          (item) =>
            shippingRegion(
              provinces.find((province) => provinceCityId(province) === value),
              item.regions,
            ) !== undefined,
        )?.id ?? "",
      );
  }
  const field = (
    name: Exclude<keyof CheckoutFields, "invoice" | "city" | "ward" | "note">,
    label: string,
    required = false,
    type = "text",
    autoComplete?: string,
  ) => (
    <Field
      key={name}
      name={name}
      label={label}
      value={fields[name]}
      required={required}
      type={type}
      autoComplete={autoComplete}
      error={errors[name]}
      onChange={(value) => change(name, value)}
    />
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !checkoutSession) return;
    const validation = validateCheckout(fields);
    if (fields.city && !location) validation.city = "Chọn tỉnh / thành phố.";
    if (fields.ward && !wards.some((ward) => ward.name === fields.ward))
      validation.ward = "Chọn phường / xã thuộc tỉnh / thành phố đã chọn.";
    setErrors(validation);
    const firstError = Object.keys(validation)[0];
    if (firstError) {
      form.current
        ?.querySelector<HTMLElement>(`[name="${firstError}"]`)
        ?.focus();
      return;
    }
    if (stockError || couponError || !method || !fields.ward) {
      setProblem(
        stockError ||
          couponError ||
          "Khu vực này chưa có phương thức giao hàng phù hợp. Hãy chọn địa chỉ khác; giỏ và thông tin đã nhập vẫn được giữ.",
      );
      return;
    }
    if (!fixture && (!quote.data || quote.isError || quote.isFetching)) return;
    lock.current = true;
    setSubmitting(true);
    setProblem("");
    try {
      const session = { ...checkoutSession, items };
      const recipient = {
        ...fields,
        city: shippingRegion(location, method.regions)!,
      };
      if (!fixture) {
        if (!contextReady)
          throw new Error(
            "Chưa tải được phương thức giao hàng. Hãy tải lại trang.",
          );
        const result = await submitOrder({
          session,
          fields: recipient,
          shippingId: method.id,
          paymentMethod: activePayment,
          expectedTotal: totals.total,
          coupon: coupon || undefined,
        });
        if (coupon) void queryClient.invalidateQueries({ queryKey: vouchersQueryKey });
        if (result.accessProof)
          saveAccessProof(result.order.code, result.accessProof);
        completeOrder(
          session,
          result.order.items.flatMap((i) =>
            i.variantId
              ? [{ variantId: i.variantId, quantity: i.quantity }]
              : [],
          ),
        );
        try {
          sessionStorage.setItem("machmo.created-order.v1", result.order.code);
        } catch {
          // The order is already committed; storage is only a one-time UI hint.
        }
        router.push(
          activePayment === "cod"
            ? `/checkout/success/${result.order.code}`
            : `/checkout/payment/${result.order.code}`,
        );
        return;
      }
      const { submitMockOrder } = await import("@/lib/mock-shopping-service");
      const order = await submitMockOrder({
        session,
        fields: recipient,
        shippingId: method.id,
        paymentMethod: payment,
        coupon,
        orders,
        simulateFailure,
      });
      finishCheckout(order, session);
      router.push(
        payment === "cod"
          ? `/checkout/success/${order.id}`
          : `/checkout/payment/${order.id}`,
      );
    } catch (error) {
      if (error instanceof CheckoutRequestError && error.code &&
        (error.code === "PRICE_CHANGED" || error.code === "INVALID_VOUCHER" || error.code.startsWith("VOUCHER_") ||
          error.code === "SHIPPING_UNAVAILABLE" || error.code === "INSUFFICIENT_STOCK")) {
        await quote.refetch();
        if (coupon) void queryClient.invalidateQueries({ queryKey: vouchersQueryKey });
      }
      setProblem(error instanceof Error ? error.message : "Chưa tạo được đơn. Giỏ và thông tin vẫn được giữ; hãy thử lại.");
      lock.current = false;
      setSubmitting(false);
    }
  }
  if (!ready)
    return (
      <main className="shopping-page container" id="main-content">
        <p role="status">Đang khôi phục lựa chọn thanh toán…</p>
      </main>
    );
  if (!checkoutSession || !items.length)
    return (
      <main className="shopping-page container" id="main-content">
        <div className="shopping-card shopping-empty">
          <Icon name="shopping-bag" size={36} />
          <h1>Chưa có lựa chọn thanh toán</h1>
          <p>
            Phiên thanh toán trống hoặc không hợp lệ. Sản phẩm trong giỏ vẫn
            được giữ lại.
          </p>
          <Link className="button button--primary" href="/cart">
            Chọn sản phẩm trong giỏ
          </Link>
        </div>
      </main>
    );
  return (
    <main className="shopping-page checkout-page container" id="main-content">
      <div className="shopping-page-heading">
        <div>
          <p className="eyebrow">THANH TOÁN KHÁCH VÃNG LAI</p>
          <h1>Hoàn tất đơn hàng</h1>
          <p className="shopping-muted">
            {checkoutSession.source === "buy_now"
              ? "Mua ngay · Lựa chọn này độc lập với giỏ hàng của bạn."
              : "Chỉ thanh toán các sản phẩm đã chọn trong giỏ."}
          </p>
        </div>
        <span className="checkout-assurance">
          <Icon name="shield-check" size={18} /> Không cần tài khoản
        </span>
      </div>
      <p className="shopping-demo-note">
        {fixture
          ? "Bản mẫu mua sắm · Không tạo đơn thực tế."
          : testContext
            ? "Môi trường phát triển · Tạo đơn thử nghiệm và trừ tồn kho thử nghiệm. Không thu tiền hoặc giao hàng thật."
            : "Giá và tồn kho được xác nhận khi tạo đơn. Chuyển khoản giữ trạng thái chờ xác nhận."}
      </p>
      <form
        className="shopping-layout"
        ref={form}
        noValidate
        onSubmit={submit}
        id="checkout-form"
      >
        <div className="checkout-sections">
          <section
            className="shopping-card checkout-section"
            aria-labelledby="delivery-title"
          >
            <h2 id="delivery-title">
              <span>1</span> Thông tin nhận hàng
            </h2>
            <p className="shopping-muted">Các trường có dấu * là bắt buộc.</p>
            <div className="checkout-fields">
              {field("name", "Họ và tên", true, "text", "name")}
              {field("phone", "Số điện thoại", true, "tel", "tel")}
              {field(
                "email",
                "Email (không bắt buộc)",
                false,
                "email",
                "email",
              )}
              <div className="checkout-field">
                <label htmlFor="checkout-city">Tỉnh / Thành phố *</label>
                <select
                  id="checkout-city"
                  name="city"
                  value={fields.city}
                  onChange={(event) => change("city", event.target.value)}
                  disabled={!provinces.length}
                  aria-busy={!provinces.length && !errors.city}
                  required
                  aria-invalid={Boolean(errors.city)}
                  aria-describedby={errors.city ? "error-city" : "address-demo"}
                >
                  <option value="">Chọn tỉnh / thành phố</option>
                  {provinces.map((item) => (
                    <option key={item.code} value={provinceCityId(item)}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {errors.city ? (
                  <p className="field-error" id="error-city">
                    ! {errors.city}
                  </p>
                ) : null}
              </div>
              <div className="checkout-field">
                <label htmlFor="checkout-ward">Phường / Xã *</label>
                <select
                  id="checkout-ward"
                  name="ward"
                  required
                  value={fields.ward}
                  disabled={!location || wardsLoading || !wards.length}
                  aria-busy={wardsLoading}
                  onChange={(event) => change("ward", event.target.value)}
                  aria-invalid={Boolean(errors.ward)}
                  aria-describedby={errors.ward ? "error-ward" : undefined}
                >
                  <option value="">Chọn phường / xã</option>
                  {wards.map((ward) => (
                    <option value={ward.name} key={ward.code}>
                      {ward.name}
                    </option>
                  ))}
                </select>
                {errors.ward ? (
                  <p className="field-error" id="error-ward">
                    ! {errors.ward}
                  </p>
                ) : null}
              </div>
              {field(
                "address",
                "Địa chỉ cụ thể",
                true,
                "text",
                "street-address",
              )}
              <div className="checkout-field checkout-field--full">
                <label htmlFor="checkout-note">
                  Ghi chú đơn hàng (không bắt buộc)
                </label>
                <textarea
                  id="checkout-note"
                  name="note"
                  value={fields.note}
                  onChange={(event) => change("note", event.target.value)}
                  maxLength={500}
                  rows={2}
                />
              </div>
            </div>
            <p className="shopping-muted" id="address-demo">
              Chọn tỉnh / thành phố, sau đó chọn phường / xã tương ứng. Thông
              tin người nhận không được lưu trên trình duyệt.
            </p>
          </section>
          <section
            className="shopping-card checkout-section"
            aria-labelledby="shipping-title"
          >
            <h2 id="shipping-title">
              <span>2</span> Phương thức vận chuyển
            </h2>
            {!fields.city || !fields.ward ? (
              <p className="shopping-muted">
                Chọn tỉnh / thành phố và phường / xã để xem cách giao hàng.
              </p>
            ) : null}
            <fieldset className="checkout-options">
              <legend className="visually-hidden">
                Chọn phương thức vận chuyển
              </legend>
              {shippingMethods.map((item) => {
                const available =
                  shippingRegion(location, item.regions) !== undefined &&
                  Boolean(fields.ward);
                return (
                  <label
                    className={`checkout-option${method?.id === item.id && available ? " is-selected" : ""}${!available ? " is-disabled" : ""}`}
                    key={item.id}
                  >
                    <input
                      name="shipping"
                      type="radio"
                      value={item.id}
                      checked={method?.id === item.id && available}
                      onChange={() => setShipping(item.id)}
                      disabled={!available}
                    />
                    <Icon name="truck" size={21} />
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {available
                          ? `Dự kiến ${item.estimate} (mẫu)`
                          : "Chưa hỗ trợ địa chỉ đang chọn"}
                      </small>
                    </span>
                    <b>{currency.format(item.fee)}</b>
                  </label>
                );
              })}
            </fieldset>
            {fields.city && fields.ward && !method ? (
              <p className="shopping-warning">
                Chưa hỗ trợ vận chuyển tới khu vực này. Chọn khu vực khác để
                tiếp tục; thông tin và giỏ vẫn được giữ.
              </p>
            ) : null}
          </section>
          <section
            className="shopping-card checkout-section"
            aria-labelledby="payment-title"
          >
            <h2 id="payment-title">
              <span>3</span> Phương thức thanh toán
            </h2>
            <fieldset className="checkout-options">
              <legend className="visually-hidden">
                Chọn phương thức thanh toán
              </legend>
              {paymentMethods
                .filter((item) => item.id !== "online")
                .map((item) => (
                  <label
                    key={item.id}
                    className={`checkout-option${activePayment === item.id ? " is-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      value={item.id}
                      checked={activePayment === item.id}
                      disabled={!fixture && (!enabledPayments.includes(item.id) || (Boolean(noTransfer) && item.id === "bank_transfer"))}
                      onChange={() => setPayment(item.id)}
                    />
                    <Icon
                      name={item.id === "cod" ? "box" : "credit-card"}
                      size={21}
                    />
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {fixture
                          ? item.description
                          : item.id === "cod"
                            ? "Thanh toán khi nhận hàng."
                            : noTransfer ? "Đơn hàng 0 ₫ không cần chuyển khoản." : (bankTransferError ??
                              "Quét mã QR bằng ứng dụng ngân hàng, chuyển khoản và gửi ảnh giao dịch qua Zalo để VOLT Store xác nhận.")}
                      </small>
                    </span>
                  </label>
                ))}
            </fieldset>
            {activePayment === "bank_transfer" ? (
              <>
                <PaymentInstructions compact />
                <p className="shopping-muted">
                  Đơn hàng sẽ được xử lý sau khi shop kiểm tra và xác nhận thanh
                  toán.
                </p>
              </>
            ) : null}
          </section>
          <section className="shopping-card checkout-section">
            <label className="checkout-invoice">
              <input
                type="checkbox"
                disabled={!fixture}
                checked={fields.invoice}
                onChange={(event) => change("invoice", event.target.checked)}
              />{" "}
              Tôi cần xuất hóa đơn VAT{" "}
              {!fixture ? "(chưa hỗ trợ trực tuyến)" : ""}
            </label>
            {fields.invoice ? (
              <>
                <p className="shopping-muted">
                  Chỉ mô phỏng thu thập thông tin, không phát hành hóa đơn.
                </p>
                <div className="checkout-fields">
                  {field("company", "Tên công ty", true)}
                  {field("taxId", "Mã số thuế", true)}
                  {field("invoiceAddress", "Địa chỉ xuất hóa đơn", true)}
                  {field("invoiceEmail", "Email nhận hóa đơn", true, "email")}
                </div>
              </>
            ) : null}
          </section>
          {fixture ? (
            <details className="shopping-simulation">
              <summary>Công cụ mô phỏng</summary>
              <label>
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(event) => setSimulateFailure(event.target.checked)}
                />{" "}
                Mô phỏng lỗi tạo đơn (giữ nguyên giỏ và biểu mẫu)
              </label>
            </details>
          ) : null}
        </div>
        <aside className="shopping-card shopping-summary checkout-summary">
          <h2>
            Tóm tắt đơn hàng <span>({items.length} loại)</span>
          </h2>
          <details className="checkout-items" open>
            <summary>Danh sách linh kiện</summary>
            <ul>
              {items.map(({ product, quantity }) => (
                <li key={product.id}>
                  <div className="checkout-item-image">
                    <ProductIllustration
                      art={product.art}
                      image={product.image}
                      label={product.name}
                      placeholder={!product.image}
                    />
                  </div>
                  <div>
                    <strong>{product.name}</strong>
                    <small>SKU: {product.sku}</small>
                    <small>
                      Số lượng: {quantity} {product.sellingUnit ?? "cái"}
                    </small>
                  </div>
                  <b>
                    {currency.format(
                      quantity > 0 ? lineTotal(product, quantity) : 0,
                    )}
                  </b>
                </li>
              ))}
            </ul>
          </details>
          {!fixture ? (
            <details className="checkout-coupon" onToggle={(event) => setVoucherOpen(event.currentTarget.open)}>
              <summary>Voucher{coupon ? ` · ${coupon}` : ""}</summary>
              {!signedIn ? (
                <p><LoginLink className="shopping-text-button">Đăng nhập</LoginLink> để dùng voucher.</p>
              ) : (
                <div className="coupon-controls">
                  <label className="visually-hidden" htmlFor="checkout-voucher">Mã voucher</label>
                  <input id="checkout-voucher" value={couponDraft} maxLength={30} placeholder="Nhập mã voucher"
                    onChange={(event) => setCouponDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        selectVoucher(couponDraft);
                      }
                    }} />
                  <button type="button" className="button shopping-outline" onClick={() => selectVoucher(couponDraft)}>Áp dụng</button>
                </div>
              )}
              {voucherOpen ? <VoucherList onSelect={signedIn ? selectVoucher : undefined} selected={coupon} /> : null}
              {coupon ? <p className="coupon-applied">
                {coupon}
                <button type="button" className="shopping-text-button" onClick={clearVoucher}>Gỡ mã</button>
              </p> : null}
              {couponMessage ? <p role="status">{couponMessage}</p> : null}
            </details>
          ) : (
            <details className="checkout-coupon">
              <summary>Bạn có mã giảm giá?</summary>
              <p className="shopping-muted">
                Mã mẫu: MACHMO10 · giảm 10%, tối đa 50.000đ, từ 100.000đ.
                HETHAN: mã hết hạn.
              </p>
              <div className="coupon-controls">
                <label className="visually-hidden" htmlFor="coupon">
                  Mã giảm giá
                </label>
                <input
                  id="coupon"
                  value={couponDraft}
                  onChange={(event) => setCouponDraft(event.target.value)}
                  placeholder="Nhập mã giảm giá"
                  maxLength={30}
                />
                <button
                  type="button"
                  className="button shopping-outline"
                  onClick={() => {
                    const result = couponResult(
                      couponDraft || "INVALID",
                      cartSubtotal(items),
                    );
                    setCouponMessage(result.error || "Đã áp dụng mã giảm giá.");
                    if (!result.error)
                      setCoupon(couponDraft.trim().toUpperCase());
                  }}
                >
                  Áp dụng
                </button>
              </div>
              {couponMessage ? (
                <p role="status" className="shopping-muted">
                  {couponMessage}
                </p>
              ) : null}
              {coupon ? (
                <p className="coupon-applied">
                  {coupon}
                  <button
                    type="button"
                    className="shopping-text-button"
                    onClick={() => {
                      setCoupon("");
                      setCouponDraft("");
                      setCouponMessage("Đã xóa mã giảm giá.");
                    }}
                  >
                    Xóa mã
                  </button>
                </p>
              ) : null}
            </details>
          )}
          <div className="shopping-totals" aria-live="polite">
            <p className="shopping-total-row">
              Tạm tính <strong>{currency.format(totals.subtotal)}</strong>
            </p>
            <p className="shopping-total-row">
              {fixture ? "Giảm giá" : "Giảm voucher"} <strong>−{currency.format(totals.discount)}</strong>
            </p>
            <p className="shopping-total-row">
              Vận chuyển{" "}
              <strong>
                {method && fields.ward
                  ? currency.format(totals.shippingFee)
                  : "Chọn địa chỉ"}
              </strong>
            </p>
            <p className="shopping-total-row shopping-grand-total">
              {method ? "Tổng thanh toán" : "Tổng tạm tính"}{" "}
              <strong>{currency.format(totals.total)}</strong>
            </p>
          </div>
          {stockError || couponError ? (
            <p className="shopping-warning" role="alert">
              {stockError || couponError}{" "}
              <Link href="/cart">Kiểm tra giỏ hàng</Link>
            </p>
          ) : null}
          {!fixture && quote.isFetching ? <p role="status" className="shopping-muted">Đang cập nhật tổng thanh toán…</p> : null}
          {!fixture && quote.isError ? (
            <p className="shopping-warning" role="alert">
              {quote.error.message}{" "}
              <button type="button" className="shopping-text-button" onClick={() => void quote.refetch()}>Thử lại</button>
              {coupon ? <>{" "}<button type="button" className="shopping-text-button" onClick={clearVoucher}>Gỡ mã</button></> : null}
            </p>
          ) : null}
          {problem && !quote.isError ? (
            <p className="shopping-warning" role="alert">
              {problem}
            </p>
          ) : null}
          <button
            className="button button--primary checkout-submit"
            disabled={!contextReady || submitting || Boolean(stockError) ||
              (!fixture && (!quote.data || quote.isError || quote.isFetching))}
            type="submit"
          >
            {submitting
              ? fixture
                ? "Đang tạo đơn mô phỏng…"
                : "Đang xác nhận đơn hàng…"
              : activePayment === "cod"
                ? "Đặt hàng"
                : activePayment === "bank_transfer"
                  ? fixture
                    ? "Đặt hàng và xem QR mẫu"
                    : "Đặt hàng & nhận mã QR"
                  : "Tiếp tục thanh toán"}
            <Icon name="arrow-right" size={17} />
          </button>
          <p className="shopping-muted">
            {fixture
              ? "Đơn hàng mô phỏng. Không có khoản thanh toán thật."
              : testContext
                ? "Đơn thử nghiệm · không thu tiền thật."
                : "Đơn chỉ thành công khi máy chủ xác nhận."}
          </p>
        </aside>
      </form>
    </main>
  );
}
