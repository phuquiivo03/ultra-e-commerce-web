"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, TicketPercent } from "lucide-react";
import { CatalogDialog } from "@/components/catalog/catalog-dialog";
import { Icon } from "@/components/ui/icon";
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
  const [copyResult, setCopyResult] = useState<{
    code: string;
    success: boolean;
  } | null>(null);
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
      setCopyResult({ code, success: true });
    } catch {
      setCopyResult({ code, success: false });
    }
  }

  if (isPending)
    return (
      <p className="voucher-list__feedback" role="status">
        Đang tải voucher…
      </p>
    );
  if (isError)
    return (
      <div className="voucher-list__feedback">
        <p role="alert">Chưa tải được voucher.</p>
        <button
          type="button"
          className="shopping-text-button"
          onClick={() => void refetch()}
        >
          Thử lại
        </button>
      </div>
    );
  if (!data.length)
    return (
      <p className="voucher-list__feedback">
        <TicketPercent aria-hidden="true" size={20} />
        Hiện chưa có voucher khả dụng.
      </p>
    );

  return (
    <>
      <ul className="voucher-list" role="list">
        {data.map((voucher) => {
          const isSelected = selected === voucher.code;
          const isCopied =
            copyResult?.success && copyResult.code === voucher.code;
          const discount =
            voucher.discountType === "percent"
              ? `${voucher.value}%`
              : currency.format(voucher.value);

          return (
            <li
              key={voucher.code}
              className="voucher-ticket"
              data-visibility={voucher.visibility}
              data-state={
                voucher.used ? "used" : isSelected ? "selected" : undefined
              }
            >
              <div className="voucher-ticket__stub" aria-hidden="true">
                <TicketPercent size={25} />
              </div>
              <div className="voucher-ticket__body">
                <span className="voucher-ticket__visibility">
                  {voucher.visibility === "assigned"
                    ? "Cấp riêng"
                    : "Công khai"}
                </span>
                <strong className="voucher-ticket__discount">
                  Giảm {discount}
                </strong>
                <p className="voucher-ticket__minimum">
                  {voucher.minimum > 0
                    ? `Tiền hàng từ ${currency.format(voucher.minimum)}`
                    : "Không yêu cầu đơn tối thiểu"}
                </p>
                <p className="voucher-ticket__expiry">
                  <CalendarDays aria-hidden="true" size={14} />
                  <span>
                    Hạn dùng{" "}
                    <time dateTime={voucher.expiresAt}>
                      {voucherExpiryFormat.format(new Date(voucher.expiresAt))}
                    </time>
                  </span>
                </p>
                <div className="voucher-ticket__footer">
                  <code className="voucher-ticket__code">{voucher.code}</code>
                  {voucher.used ? (
                    <span className="voucher-ticket__status">Đã dùng</span>
                  ) : onSelect ? (
                    <button
                      type="button"
                      className="voucher-ticket__action voucher-ticket__action--select"
                      aria-label={
                        isSelected
                          ? `Đã chọn ${voucher.code}`
                          : `Chọn ${voucher.code}`
                      }
                      disabled={isSelected}
                      onClick={() => onSelect(voucher.code)}
                    >
                      {isSelected ? <Icon name="check" size={15} /> : null}
                      {isSelected ? "Đã chọn" : "Chọn"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="voucher-ticket__action"
                      aria-label={
                        isCopied
                          ? `Đã sao chép mã ${voucher.code}`
                          : `Sao chép mã ${voucher.code}`
                      }
                      onClick={() => void copy(voucher.code)}
                    >
                      <Icon name={isCopied ? "check" : "copy"} size={15} />
                      {isCopied ? "Đã sao chép" : "Sao chép"}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p
        className={
          copyResult?.success === false
            ? "voucher-list__feedback"
            : "visually-hidden"
        }
        role="status"
      >
        {copyResult
          ? copyResult.success
            ? `Đã sao chép mã ${copyResult.code}.`
            : `Chưa sao chép được. Bạn có thể nhập mã ${copyResult.code} khi thanh toán.`
          : null}
      </p>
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
