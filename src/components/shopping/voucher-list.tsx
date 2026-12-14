"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import { currency } from "@/lib/format";
import { voucherExpiryFormat, type Voucher } from "@/lib/vouchers";

export const vouchersQueryKey = ["storefront", "vouchers"] as const;

export function VoucherList({
  onSelect,
  selected,
}: {
  onSelect?: (code: string) => void;
  selected?: string;
}) {
  const [notice, setNotice] = useState("");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: vouchersQueryKey,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/vouchers", {
        cache: "no-store",
        signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      return data.vouchers as Voucher[];
    },
    retry: false,
  });

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Đã sao chép mã ${code}.`);
    } catch {
      setNotice(
        `Chưa sao chép được. Bạn có thể nhập mã ${code} khi thanh toán.`,
      );
    }
  }

  if (isPending) return <p role="status">Đang tải voucher…</p>;
  if (isError)
    return (
      <p role="alert">
        Chưa tải được voucher.{" "}
        <button
          type="button"
          className="shopping-text-button"
          onClick={() => void refetch()}
        >
          Thử lại
        </button>
      </p>
    );
  if (!data.length) return <p>Hiện chưa có voucher khả dụng.</p>;

  return (
    <>
      <ul className="voucher-list">
        {data.map((voucher) => (
          <li key={voucher.code}>
            <div>
              <strong>{voucher.code}</strong>{" "}
              <span>
                {voucher.visibility === "assigned" ? "Cấp riêng" : "Công khai"}
              </span>
              <p>
                Giảm{" "}
                {voucher.discountType === "percent"
                  ? `${voucher.value}%`
                  : currency.format(voucher.value)}
              </p>
              {voucher.minimum > 0 ? (
                <p>Tiền hàng từ {currency.format(voucher.minimum)}</p>
              ) : null}
              <p>
                Hạn dùng{" "}
                <time dateTime={voucher.expiresAt}>
                  {voucherExpiryFormat.format(new Date(voucher.expiresAt))}
                </time>
              </p>
            </div>
            {voucher.used ? (
              <span>Đã dùng</span>
            ) : onSelect ? (
              <button
                type="button"
                className="shopping-text-button"
                disabled={selected === voucher.code}
                onClick={() => onSelect(voucher.code)}
              >
                {selected === voucher.code ? "Đã chọn" : `Chọn ${voucher.code}`}
              </button>
            ) : (
              <button
                type="button"
                className="shopping-text-button"
                onClick={() => void copy(voucher.code)}
              >
                Sao chép
              </button>
            )}
          </li>
        ))}
      </ul>
      {notice ? <p role="status">{notice}</p> : null}
    </>
  );
}

export function VoucherDialog({
  onClose,
  returnFocusTo,
}: {
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
}) {
  return (
    <CatalogDialog
      title="Voucher"
      className="shopping-favorites"
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <div className="shopping-panel-content">
        <VoucherList />
      </div>
    </CatalogDialog>
  );
}
