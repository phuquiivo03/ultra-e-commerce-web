"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "nextjs-toploader/app";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { currency } from "@/lib/format";
import { orderPost, StatusBadge } from "./shared";

type Variant = {
  id: string;
  name: string;
  stock: number;
  min: number;
  step: number;
  price: number;
  tiers: { min: number; price: number }[];
};

type Product = { id: string; name: string; variants: Variant[] };
type Line = Variant & { productName: string; quantity: string };

const maxQuantity = (variant: Variant) => Math.min(variant.stock, 10_000);
const unitPrice = (variant: Variant, quantity: number) =>
  variant.tiers.find((tier) => tier.min <= quantity)?.price ?? variant.price;

export function StoreOrderForm() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [productId, setProductId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestKey = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchTerm(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const catalog = useQuery({
    queryKey: ["admin", "orders", "store-catalog", searchTerm],
    queryFn: ({ signal }) =>
      orderPost<Product[]>(
        { action: "store_catalog", search: searchTerm },
        signal,
      ),
    refetchOnWindowFocus: true,
  });

  const searching = search.trim() !== searchTerm || catalog.isFetching;
  const products = searching || catalog.isError ? [] : (catalog.data ?? []);
  const product = products.find((item) => item.id === productId);
  const invalidQuantity = lines.some((line) => {
    const quantity = Number(line.quantity);
    return (
      !Number.isInteger(quantity) ||
      quantity < line.min ||
      quantity > maxQuantity(line) ||
      (quantity - line.min) % line.step !== 0
    );
  });
  const total = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity) || 0;
    return sum + unitPrice(line, quantity) * quantity;
  }, 0);
  const totalTooHigh = total > 999_999_999_999;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !lines.length || invalidQuantity || totalTooHigh) return;
    const fields = new FormData(event.currentTarget);
    requestKey.current ??= crypto.randomUUID();
    setPending(true);
    setError("");
    try {
      const { id } = await orderPost<{ id: string }>({
        action: "create_store",
        idempotencyKey: requestKey.current,
        name: String(fields.get("name")).trim(),
        phone: String(fields.get("phone")).trim(),
        email: String(fields.get("email")).trim(),
        expectedTotal: total,
        items: lines.map((line) => ({
          variantId: line.id,
          quantity: Number(line.quantity),
        })),
      });
      router.replace(`/admin/orders/${id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể xác nhận đã tạo đơn. Vui lòng thử lại.",
      );
      if (!(cause instanceof Error) || cause.cause !== 409) {
        setPending(false);
        return;
      }
      void catalog.refetch();
      try {
        const current = await orderPost<Product[]>({
          action: "store_catalog",
          variantIds: lines.map((line) => line.id),
        });
        const variants = new Map(
          current.flatMap((item) =>
            item.variants.map(
              (variant) =>
                [variant.id, { ...variant, productName: item.name }] as const,
            ),
          ),
        );
        setLines(
          lines.map((line) => ({
            ...line,
            ...(variants.get(line.id) ?? { stock: 0 }),
          })),
        );
      } catch {
        // Preserve the entered order when the inventory refresh also fails.
      } finally {
        setPending(false);
      }
    }
  }

  return (
    <>
      <div className="admin-page-heading oms-list-heading">
        <div>
          <h1>Tạo đơn tại cửa hàng</h1>
          <div className="oms-store-status">
            <StatusBadge value="delivered" />
            <StatusBadge value="paid" payment />
            <span>Nhận hàng tại cửa hàng</span>
          </div>
        </div>
        <Link className="admin-button admin-button--quiet" href="/admin/orders">
          Danh sách đơn hàng
        </Link>
      </div>
      <form className="oms-store-form" onSubmit={submit} aria-busy={pending}>
        <fieldset
          disabled={pending}
          className="admin-card oms-panel oms-store-fields"
        >
          <legend className="oms-store-legend">Thông tin khách vãng lai</legend>
          <div className="admin-form-grid">
            <label className="admin-field">
              Họ và tên
              <input
                name="name"
                autoComplete="off"
                required
                minLength={2}
                maxLength={120}
              />
            </label>
            <label className="admin-field">
              Số điện thoại
              <input
                name="phone"
                type="tel"
                autoComplete="off"
                required
                pattern="(0[0-9]{9}|\+84[0-9]{9})"
              />
              <small>10 chữ số bắt đầu bằng 0 hoặc +84 và 9 chữ số.</small>
            </label>
            <label className="admin-field">
              Email (không bắt buộc)
              <input
                name="email"
                type="email"
                autoComplete="off"
                maxLength={254}
              />
            </label>
          </div>
        </fieldset>

        <fieldset
          disabled={pending}
          className="admin-card oms-panel oms-store-fields"
        >
          <legend className="oms-store-legend">Thêm sản phẩm</legend>
          <div className="admin-form-grid">
            <label className="admin-field">
              Tìm theo tên sản phẩm, biến thể hoặc MPN
              <input
                type="search"
                value={search}
                maxLength={120}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setProductId("");
                }}
              />
            </label>
            <label className="admin-field">
              Sản phẩm
              <select
                value={product?.id ?? ""}
                onChange={(event) => setProductId(event.target.value)}
                disabled={!products.length}
              >
                <option value="">Chọn sản phẩm</option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {searching ? <p role="status">Đang tải sản phẩm…</p> : null}
          {!searching && catalog.isError ? (
            <p role="alert">
              {catalog.error.message}{" "}
              <button
                type="button"
                className="admin-button admin-button--quiet"
                onClick={() => void catalog.refetch()}
              >
                Thử lại
              </button>
            </p>
          ) : null}
          {!searching && !catalog.isError && !products.length ? (
            <p role="status">Không tìm thấy sản phẩm.</p>
          ) : null}
          {products.length === 20 ? (
            <p className="oms-muted">
              Đang hiển thị 20 kết quả đầu tiên. Nhập thêm từ khóa để thu hẹp
              tìm kiếm.
            </p>
          ) : null}
          {product ? (
            <ul className="oms-store-rows" aria-label="Biến thể và tồn kho">
              {product.variants.map((variant) => {
                const added = lines.some((line) => line.id === variant.id);
                return (
                  <li key={variant.id} className="oms-store-row">
                    <div>
                      <strong>{variant.name}</strong>
                      <small>
                        {variant.stock === 0
                          ? "Hết hàng · Tồn 0"
                          : `Tồn ${variant.stock}`}{" "}
                        · {currency.format(unitPrice(variant, variant.min))}/sp
                      </small>
                      {variant.stock > 0 &&
                      maxQuantity(variant) < variant.min ? (
                        <small>Tối thiểu {variant.min} sản phẩm</small>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="admin-button admin-button--quiet"
                      aria-label={
                        added
                          ? `Đã thêm ${variant.name}`
                          : `Thêm ${variant.name}`
                      }
                      disabled={
                        added ||
                        maxQuantity(variant) < variant.min ||
                        lines.length >= 50
                      }
                      onClick={() =>
                        setLines([
                          ...lines,
                          {
                            ...variant,
                            productName: product.name,
                            quantity: String(variant.min),
                          },
                        ])
                      }
                    >
                      {added ? "Đã thêm" : "Thêm"}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </fieldset>

        <fieldset
          disabled={pending}
          className="admin-card oms-panel oms-store-fields"
        >
          <legend className="oms-store-legend">Đơn tại quầy</legend>
          {lines.length ? (
            <ul className="oms-store-rows">
              {lines.map((line) => (
                <li className="oms-store-row oms-store-line" key={line.id}>
                  <div>
                    <strong>
                      {line.productName} · {line.name}
                    </strong>
                    <small>
                      Tồn {line.stock} ·{" "}
                      {currency.format(unitPrice(line, Number(line.quantity)))}
                      /sp
                    </small>
                    {line.min > 1 || line.step > 1 ? (
                      <small>
                        Tối thiểu {line.min} · Bước mua {line.step}
                      </small>
                    ) : null}
                  </div>
                  <label className="admin-field">
                    Số lượng
                    <input
                      aria-label={`Số lượng ${line.productName} · ${line.name}`}
                      type="number"
                      required
                      min={line.min}
                      max={maxQuantity(line)}
                      step={line.step}
                      value={line.quantity}
                      onChange={(event) =>
                        setLines(
                          lines.map((item) =>
                            item.id === line.id
                              ? { ...item, quantity: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <span>
                    {currency.format(
                      unitPrice(line, Number(line.quantity)) *
                        (Number(line.quantity) || 0),
                    )}
                  </span>
                  <button
                    type="button"
                    className="admin-button admin-button--quiet"
                    aria-label={`Xóa ${line.productName} · ${line.name}`}
                    onClick={() =>
                      setLines(lines.filter((item) => item.id !== line.id))
                    }
                  >
                    Xóa
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có sản phẩm trong đơn.</p>
          )}
          {lines.length === 50 ? <p>Mỗi đơn có tối đa 50 biến thể.</p> : null}
          <div className="oms-store-total">
            <span>Tổng đã thu</span>
            <strong>{currency.format(total)}</strong>
          </div>
          {invalidQuantity ? (
            <p role="status">
              Kiểm tra số lượng từng dòng theo tồn kho và mức mua hiển thị.
            </p>
          ) : null}
          {totalTooHigh ? (
            <p role="status">Giá trị đơn hàng vượt giới hạn cho phép.</p>
          ) : null}
          {error ? (
            <p role="alert" className="oms-error">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            className="admin-button"
            disabled={
              pending || !lines.length || invalidQuantity || totalTooHigh
            }
          >
            {pending ? "Đang tạo đơn…" : "Xác nhận đã thu tiền và tạo đơn"}
          </button>
        </fieldset>
      </form>
    </>
  );
}
