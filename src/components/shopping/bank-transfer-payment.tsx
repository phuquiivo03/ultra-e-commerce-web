"use client";
import { ZaloSupportLink } from "@/components/zalo-support-link";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useStorefront } from "@/components/storefront-interactions";
import {
  lookupOrder,
  reportBankTransfer,
  type OrderSummary,
} from "@/lib/checkout-client";
import { validPaymentBank } from "@/lib/payments/vietqr";
import { currency } from "@/lib/format";
import { PaymentInstructions } from "./payment-instructions";

export function BankTransferPayment({
  order,
  proof,
  full = false,
  onUpdate,
}: {
  order: OrderSummary;
  proof: string;
  full?: boolean;
  onUpdate: (order: OrderSummary) => void;
}) {
  const { notify } = useStorefront();
  const [qr, setQr] = useState("");
  const [qrError, setQrError] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [problem, setProblem] = useState("");
  const eligible = order.status === "new" && order.paymentStatus === "pending";
  const bank = validPaymentBank(order.paymentBank) ? order.paymentBank : null;
  const bankReady = Boolean(bank);
  const paid = order.paymentStatus === "paid";
  const cancelled = order.status === "cancelled";
  useEffect(() => {
    if (!full || !eligible || !bankReady || !order.paymentReference) return;
    const controller = new AbortController();
    let blobUrl = "";
    fetch("/api/orders/payment/qr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({ code: order.code, proof }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json();
          throw new Error(body.error);
        }
        if (response.headers.get("content-type") !== "image/png")
          throw new Error("Mã QR trả về không hợp lệ.");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        blobUrl = URL.createObjectURL(blob);
        setQr(blobUrl);
        setQrError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setQrError(
            error instanceof Error ? error.message : "Không tải được mã QR.",
          );
      });
    return () => {
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // The server reads the immutable snapshot. Refreshing status does not refetch the QR.
  }, [
    full,
    eligible,
    order.code,
    order.paymentReference,
    bankReady,
    proof,
    retry,
  ]);
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(`Đã sao chép ${label}.`);
    } catch {
      notify(
        "Không thể sao chép. Vui lòng chọn thông tin và sao chép thủ công.",
      );
    }
  }
  async function update(report = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setProblem("");
    try {
      const result = await (report ? reportBankTransfer : lookupOrder)(
        order.code,
        proof,
      );
      onUpdate(result.order);
      notify(
        report
          ? "Đã báo chuyển khoản. Shop sẽ kiểm tra giao dịch thực nhận."
          : "Đã cập nhật trạng thái đơn hàng.",
      );
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật trạng thái.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const zaloMessage = `Xin chào VOLT Store, tôi đã chuyển khoản thanh toán đơn hàng ${order.code}. Số tiền: ${currency.format(order.total)}. Nội dung chuyển khoản: ${order.paymentReference ?? "chưa được cấp"}. Tôi gửi kèm ảnh giao dịch để shop kiểm tra.`;
  const rows = [
    ["Ngân hàng", bank?.bankName, false],
    ["Số tài khoản", bank?.accountNumber, true],
    ["Chủ tài khoản", bank?.accountName, false],
    ["Nội dung chuyển khoản", order.paymentReference, true],
  ] as const;
  return (
    <section
      className={`shopping-card order-panel vietqr-payment${full ? " vietqr-payment--full" : ""}`}
      aria-label="Chuyển khoản VietQR"
    >
      <div className="order-panel__heading">
        <div>
          <p className="eyebrow">CHUYỂN KHOẢN VIETQR</p>
          <h2>
            {paid
              ? "Đã thanh toán"
              : cancelled
                ? "Đơn hàng đã hủy"
                : order.paymentReportedAt
                  ? "Đang chờ shop xác nhận"
                  : "Chờ thanh toán"}
          </h2>
        </div>
        <Icon name="credit-card" size={22} />
      </div>
      {paid ? (
        <>
          <p>
            Thanh toán đã được xác nhận.
            {order.confirmedAt
              ? " Đơn hàng đã được xác nhận."
              : " Đơn hàng đang chờ shop xác nhận."}
          </p>
          {order.paymentVerifiedAt ? (
            <p>
              Thời điểm xác minh:{" "}
              {new Date(order.paymentVerifiedAt).toLocaleString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
              })}
            </p>
          ) : null}
        </>
      ) : cancelled ? (
        <p>
          Nếu đã chuyển khoản cho đơn đã hủy, vui lòng liên hệ shop để đối soát
          khoản tiền.
        </p>
      ) : (
        <>
          <p>
            VOLT Store sẽ kiểm tra khoản thanh toán và cập nhật trạng thái đơn hàng
            sau khi xác nhận giao dịch.
          </p>
          <div className="vietqr-transfer-grid">
            <div className="vietqr-amount">
              <span>Số tiền cần chuyển</span>
              <strong>{currency.format(order.total)}</strong>
              <button
                type="button"
                className="shopping-text-button"
                onClick={() => void copy(String(order.total), "số tiền")}
              >
                Sao chép số tiền
              </button>
            </div>
            {full && eligible && bank && order.paymentReference ? (
              <div className="vietqr-image">
                {qr && !qrError ? (
                  <>
                    {/* A private object URL already contains the full-resolution PNG. */
                    /* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qr}
                      width={270}
                      height={320}
                      alt={`Mã VietQR thanh toán ${currency.format(order.total)}, nội dung ${order.paymentReference}`}
                      onError={() =>
                        setQrError(
                          "Không hiển thị được mã QR. Vui lòng chuyển khoản bằng thông tin bên cạnh.",
                        )
                      }
                    />
                    <a
                      className="button shopping-outline"
                      download={`VietQR-${order.paymentReference}.png`}
                      href={qr}
                    >
                      Lưu mã QR
                    </a>
                  </>
                ) : (
                  <p role="status">{qrError || "Đang tạo mã QR…"}</p>
                )}
                {qrError ? (
                  <button
                    type="button"
                    className="shopping-text-button"
                    onClick={() => {
                      setQrError("");
                      setQr("");
                      setRetry((value) => value + 1);
                    }}
                  >
                    Thử tải lại mã QR
                  </button>
                ) : null}
              </div>
            ) : null}
            <dl className="order-information-list vietqr-bank">
              {rows.map(([label, value, copyable]) =>
                value ? (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <span>{value}</span>
                      {copyable ? (
                        <button
                          type="button"
                          className="shopping-text-button"
                          aria-label={`Sao chép ${label.toLowerCase()}`}
                          onClick={() => void copy(value, label.toLowerCase())}
                        >
                          <Icon name="copy" size={16} />
                        </button>
                      ) : null}
                    </dd>
                  </div>
                ) : null,
              )}
              {order.paymentReportedAt ? (
                <div>
                  <dt>Bạn đã báo chuyển khoản</dt>
                  <dd>
                    {new Date(order.paymentReportedAt).toLocaleString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          {!bank || !order.paymentReference ? (
            <p className="shopping-warning">
              Đơn hàng cũ chưa có thông tin chuyển khoản đã xác minh. Vui lòng
              liên hệ shop trước khi chuyển khoản.
            </p>
          ) : null}
          {full && eligible && bank && order.paymentReference ? (
            <>
              <PaymentInstructions />
              <p className="shopping-warning">
                Vui lòng chuyển khoản đúng số tiền và nội dung. Nếu đã chuyển
                khoản, không thực hiện giao dịch lần nữa trong lúc chờ shop xác
                nhận.
              </p>
            </>
          ) : null}
          {!full && eligible && bank && order.paymentReference ? (
            <Link
              className="button button--primary"
              href={`/checkout/payment/${order.code}`}
            >
              Tiếp tục thanh toán
            </Link>
          ) : null}
          {full ? (
            <ol
              className="vietqr-progress"
              aria-label="Tiến trình xác nhận chuyển khoản"
            >
              {[
                ["Đơn hàng đã được tạo.", Boolean(order.createdAt)],
                ["Bạn đã báo chuyển khoản.", Boolean(order.paymentReportedAt)],
                ["Shop đang kiểm tra thanh toán.", false],
                ["Đơn hàng được xác nhận.", Boolean(order.confirmedAt)],
                [
                  "Chuẩn bị và giao hàng.",
                  Boolean(order.packingAt || order.shippedAt),
                ],
              ].map(([label, complete]) => (
                <li key={String(label)} data-complete={complete}>
                  <Icon name={complete ? "check" : "minus"} size={16} />
                  {label}
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
      {/* {bank && !paid ? (
        <div className="vietqr-actions">
          <ZaloSupportLink
            className="button button--primary"
            href={bank.zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {cancelled ? "Liên hệ shop qua Zalo" : "Gửi xác nhận qua Zalo"}
          </ZaloSupportLink>
          {!cancelled ? (
            <button
              className="button shopping-outline"
              type="button"
              onClick={() => void copy(zaloMessage, "nội dung gửi Zalo")}
            >
              Sao chép nội dung gửi Zalo
            </button>
          ) : null}
          <small>
            Bạn tự đính kèm ảnh giao dịch trong cuộc trò chuyện Zalo.
          </small>
        </div>
      ) : null} */}
      {!paid ? (
        <div className="vietqr-actions">
          {eligible && !order.paymentReportedAt ? (
            <button
              className="button shopping-outline"
              type="button"
              disabled={busy}
              onClick={() => void update(true)}
            >
              Tôi đã chuyển khoản
            </button>
          ) : null}
          <button
            type="button"
            className="button shopping-outline"
            disabled={busy}
            onClick={() => void update()}
          >
            {busy ? "Đang kiểm tra…" : "Kiểm tra trạng thái"}
          </button>
        </div>
      ) : null}
      {problem ? (
        <p className="field-error" role="alert">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
