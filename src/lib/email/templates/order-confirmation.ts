import { currency } from "@/lib/format";
import { formatDeliveryAddress } from "@/lib/delivery-address";
import type { EmailContent } from "../types";

export type OrderConfirmationData = {
  code: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  items: {
    name: string;
    variant: string | null;
    sku: string | null;
    quantity: number;
    unitPrice: number;
  }[];
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

const orderDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});


export function orderConfirmationEmail(
  order: OrderConfirmationData,
): EmailContent {
  const address = formatDeliveryAddress(order.address);
  const subject = `[VOLT Store] Đã tiếp nhận đơn hàng – ${order.code}`;
  const createdAt = orderDate.format(new Date(order.createdAt));

  // Email design tokens
  const colors = {
    brand: "#172c42",
    accent: "#c2410c",
    accentLight: "#fff7ed",
    background: "#f3f4f6",
    surface: "#ffffff",
    surfaceMuted: "#f8fafc",
    text: "#1f2937",
    muted: "#64748b",
    border: "#e2e8f0",
    success: "#15803d",
    successLight: "#f0fdf4",
    warning: "#92400e",
    warningLight: "#fef3c7",
  };

  const isCOD = order.paymentMethod === "cod";

  const payment = isCOD
    ? "Thanh toán khi nhận hàng (COD)"
    : "Chuyển khoản ngân hàng";

  const paymentDescription = isCOD
    ? `Bạn sẽ thanh toán ${currency.format(order.total)} khi nhận hàng.`
    : "Đang chờ thanh toán hoặc shop xác nhận thanh toán. Vui lòng mở trang thanh toán của đơn hàng, chuyển khoản đúng thông tin. Đơn hàng sẽ được xử lý sau khi shop kiểm tra giao dịch thực nhận.";

  const totalQuantity = order.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  const totals = [
    {
      label: "Tạm tính",
      amount: currency.format(order.subtotal),
    },
    {
      label: "Phí vận chuyển",
      amount: currency.format(order.shippingFee),
    },
    ...(order.discount > 0
      ? [
          {
            label: "Giảm giá",
            amount: `-${currency.format(order.discount)}`,
          },
        ]
      : []),
  ];

  const hasMeaningfulVariant = (variant?: string | null) =>
    Boolean(
      variant?.trim() &&
        !["mặc định", "default"].includes(
          variant.trim().toLowerCase(),
        ),
    );

  // Plain-text email
  const text = [
    "ĐÃ TIẾP NHẬN ĐƠN HÀNG",
    "",
    `Xin chào ${order.customerName},`,
    "",
    "Cảm ơn bạn đã lựa chọn VOLT Store.",
    "Đơn hàng của bạn đã được ghi nhận và đang chờ xác nhận.",
    "",
    `Mã đơn hàng: ${order.code}`,
    `Ngày đặt hàng: ${createdAt}`,
    "",
    "CHI TIẾT ĐƠN HÀNG",
    `${order.items.length} mặt hàng · ${totalQuantity} sản phẩm`,
    "",
    ...order.items.map((item) =>
      [
        item.name,
        hasMeaningfulVariant(item.variant)
          ? item.variant
          : null,
        item.sku ? `SKU: ${item.sku}` : null,
        `${item.quantity} × ${currency.format(item.unitPrice)}`,
        `Thành tiền: ${currency.format(item.unitPrice * item.quantity)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    "",
    ...totals.map(
      ({ label, amount }) => `${label}: ${amount}`,
    ),
    `Tổng thanh toán: ${currency.format(order.total)}`,
    "",
    "THÔNG TIN NHẬN HÀNG",
    `Người nhận: ${order.customerName}`,
    `Số điện thoại: ${order.phone}`,
    `Địa chỉ: ${address}`,
    "",
    "THÔNG TIN THANH TOÁN",
    payment,
    paymentDescription,
    "",
    "ĐIỀU GÌ SẼ XẢY RA TIẾP THEO?",
    "1. Xác nhận đơn hàng.",
    "2. Chuẩn bị và đóng gói sản phẩm.",
    "3. Giao hàng đến bạn.",
    "",
    "Vui lòng giữ mã đơn hàng để liên hệ khi cần hỗ trợ.",
    "",
    "Cảm ơn bạn đã đồng hành cùng VOLT Store!",
    "VOLT Store — Ý tưởng của bạn, bắt đầu từ đây.",
  ].join("\n");

  // Product rows
  const rows = order.items
    .map(
      (item) => `
        <tr>
          <td style="
            padding:16px 0;
            border-bottom:1px solid ${colors.border};
          ">
            <table
              role="presentation"
              width="100%"
              cellpadding="0"
              cellspacing="0"
              border="0"
            >
              <tr>
                <td style="
                  vertical-align:top;
                  padding-right:12px;
                  word-break:break-word;
                ">
                  <p style="
                    margin:0 0 4px;
                    font-size:14px;
                    font-weight:700;
                    line-height:1.5;
                    color:${colors.text};
                  ">
                    ${escapeHtml(item.name)}
                  </p>

                  ${
                    hasMeaningfulVariant(item.variant)
                      ? `
                        <p style="
                          margin:0 0 4px;
                          font-size:12px;
                          color:${colors.muted};
                        ">
                          ${escapeHtml(item.variant!)}
                        </p>
                      `
                      : ""
                  }

                  ${
                    item.sku
                      ? `
                        <p style="
                          margin:0 0 4px;
                          font-size:12px;
                          color:${colors.muted};
                        ">
                          SKU: ${escapeHtml(item.sku)}
                        </p>
                      `
                      : ""
                  }

                  <p style="
                    margin:6px 0 0;
                    font-size:13px;
                    color:${colors.muted};
                  ">
                    ${item.quantity} ×
                    ${currency.format(item.unitPrice)}
                  </p>
                </td>

                <td
                  width="112"
                  align="right"
                  valign="top"
                  style="
                    font-size:14px;
                    font-weight:700;
                    white-space:nowrap;
                    color:${colors.text};
                  "
                >
                  ${currency.format(
                    item.unitPrice * item.quantity,
                  )}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `,
    )
    .join("");

  // Price breakdown
  const totalRows = totals
    .map(
      ({ label, amount }) => `
        <tr>
          <td style="
            padding:6px 0;
            font-size:13px;
            color:${colors.muted};
          ">
            ${label}
          </td>
          <td align="right" style="
            padding:6px 0;
            font-size:14px;
            font-weight:600;
            white-space:nowrap;
            color:${colors.text};
          ">
            ${amount}
          </td>
        </tr>
      `,
    )
    .join("");

  // Reusable next-step row
  const renderStep = (
    number: number,
    title: string,
    description: string,
  ) => `
    <tr>
      <td
        width="42"
        valign="top"
        style="padding:8px 0;"
      >
        <table
          role="presentation"
          cellpadding="0"
          cellspacing="0"
          border="0"
        >
          <tr>
            <td
              width="30"
              height="30"
              align="center"
              valign="middle"
              bgcolor="${colors.accentLight}"
              style="
                border-radius:50%;
                font-size:13px;
                font-weight:700;
                color:${colors.accent};
              "
            >
              ${number}
            </td>
          </tr>
        </table>
      </td>

      <td style="padding:8px 0;">
        <p style="
          margin:0 0 3px;
          font-size:14px;
          font-weight:700;
          color:${colors.text};
        ">
          ${title}
        </p>

        <p style="
          margin:0;
          font-size:12px;
          line-height:1.6;
          color:${colors.muted};
        ">
          ${description}
        </p>
      </td>
    </tr>
  `;

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1"
  >
  <meta
    name="x-apple-disable-message-reformatting"
  >
  <title>${escapeHtml(subject)}</title>

  <style>
    body, table, td, p, a {
      font-family: Arial, Helvetica, sans-serif;
    }

    table {
      border-spacing: 0;
    }

    @media only screen and (max-width: 480px) {
      .outer-padding {
        padding: 12px 8px !important;
      }

      .content-padding {
        padding: 20px 16px !important;
      }

      .email-heading {
        font-size: 23px !important;
      }

      .order-code {
        font-size: 12px !important;
      }

      .total-amount {
        font-size: 21px !important;
      }
    }
  </style>
</head>

<body style="
  margin:0;
  padding:0;
  background:${colors.background};
  color:${colors.text};
  font-family:Arial,Helvetica,sans-serif;
  font-size:14px;
  line-height:1.6;
  -webkit-text-size-adjust:100%;
">

  <!-- Hidden email preheader -->
  <div style="
    display:none;
    max-height:0;
    max-width:0;
    overflow:hidden;
    opacity:0;
    color:transparent;
    mso-hide:all;
  ">
    Đơn hàng của bạn đã được ghi nhận.
    Cảm ơn bạn đã lựa chọn VOLT Store!
  </div>

  <table
    role="presentation"
    width="100%"
    cellpadding="0"
    cellspacing="0"
    border="0"
    bgcolor="${colors.background}"
  >
    <tr>
      <td
        align="center"
        class="outer-padding"
        style="padding:32px 12px;"
      >

        <!-- Main email container -->
        <table
          role="presentation"
          width="100%"
          cellpadding="0"
          cellspacing="0"
          border="0"
          bgcolor="${colors.surface}"
          style="
            max-width:600px;
            border-radius:12px;
            border:1px solid ${colors.border};
            overflow:hidden;
          "
        >

          <!-- Brand header -->
          <tr>
            <td
              align="center"
              bgcolor="${colors.brand}"
              style="
                padding:26px 24px;
                border-radius:12px 12px 0 0;
              "
            >
              <p style="
                margin:0;
                font-size:26px;
                font-weight:800;
                letter-spacing:2px;
                color:#ffffff;
              ">
                VOLT STORE</span>
              </p>

              <p style="
                margin:4px 0 0;
                font-size:11px;
                letter-spacing:1px;
                color:#cbd5e1;
              ">
                LINH KIỆN ĐIỆN TỬ
              </p>
            </td>
          </tr>

          <!-- Accent line -->
          <tr>
            <td
              height="4"
              bgcolor="${colors.accent}"
              style="font-size:0;line-height:0;"
            >
              &nbsp;
            </td>
          </tr>

          <!-- Confirmation hero -->
          <tr>
            <td
              align="center"
              class="content-padding"
              style="padding:32px 28px 20px;"
            >
              <table
                role="presentation"
                cellpadding="0"
                cellspacing="0"
                border="0"
                align="center"
              >
                <tr>
                  <td
                    width="64"
                    height="64"
                    align="center"
                    valign="middle"
                    bgcolor="${colors.successLight}"
                    style="
                      border-radius:50%;
                      color:${colors.success};
                      font-size:32px;
                      font-weight:700;
                    "
                  >
                    &#10003;
                  </td>
                </tr>
              </table>

              <h1
                class="email-heading"
                style="
                  margin:16px 0 6px;
                  font-size:28px;
                  font-weight:800;
                  line-height:1.3;
                  color:${colors.brand};
                "
              >
                Đặt hàng thành công!
              </h1>

              <p style="
                margin:0;
                font-size:14px;
                color:${colors.muted};
              ">
                Cảm ơn bạn đã lựa chọn VOLT Store.
              </p>
            </td>
          </tr>

          <!-- Main content -->
          <tr>
            <td
              class="content-padding"
              style="padding:8px 28px 28px;"
            >

              <!-- Greeting -->
              <p style="
                margin:0 0 10px;
                font-size:14px;
              ">
                Xin chào
                <strong>${escapeHtml(order.customerName)}</strong>,
              </p>

              <p style="
                margin:0 0 24px;
                font-size:14px;
                line-height:1.8;
                color:${colors.muted};
              ">
                VOLT Store đã nhận được đơn hàng của bạn.
                Chúng tôi sẽ kiểm tra và chuẩn bị các linh kiện
                để gửi đến bạn sớm nhất.
              </p>

              <!-- Order reference card -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                bgcolor="${colors.surfaceMuted}"
                style="
                  border:1px solid ${colors.border};
                  border-radius:8px;
                "
              >
                <tr>
                  <td style="padding:16px;">
                    <p style="
                      margin:0 0 6px;
                      font-size:11px;
                      font-weight:700;
                      letter-spacing:1px;
                      color:${colors.muted};
                    ">
                      MÃ ĐƠN HÀNG
                    </p>

                    <p
                      class="order-code"
                      style="
                        margin:0 0 14px;
                        font-size:14px;
                        font-weight:700;
                        font-family:Consolas,monospace;
                        word-break:break-all;
                        overflow-wrap:anywhere;
                        color:${colors.brand};
                      "
                    >
                      ${escapeHtml(order.code)}
                    </p>

                    <table
                      role="presentation"
                      width="100%"
                      cellpadding="0"
                      cellspacing="0"
                      border="0"
                      style="
                        border-top:1px solid ${colors.border};
                      "
                    >
                      <tr>
                        <td style="
                          padding-top:12px;
                          font-size:12px;
                          color:${colors.muted};
                        ">
                          Ngày đặt hàng
                        </td>

                        <td align="right" style="
                          padding-top:12px;
                          font-size:12px;
                          font-weight:600;
                        ">
                          ${escapeHtml(createdAt)}
                        </td>
                      </tr>

                      <tr>
                        <td style="
                          padding-top:10px;
                          font-size:12px;
                          color:${colors.muted};
                        ">
                          Trạng thái
                        </td>

                        <td align="right" style="padding-top:10px;">
                          <span style="
                            display:inline-block;
                            padding:4px 10px;
                            background:${colors.warningLight};
                            color:${colors.warning};
                            font-size:11px;
                            font-weight:700;
                            border-radius:4px;
                          ">
                            Chờ xác nhận
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Product section -->
              <h2 style="
                margin:28px 0 4px;
                font-size:18px;
                font-weight:700;
                color:${colors.brand};
              ">
                Chi tiết đơn hàng
              </h2>

              <p style="
                margin:0 0 14px;
                font-size:12px;
                color:${colors.muted};
              ">
                ${order.items.length} mặt hàng
                &middot;
                ${totalQuantity} sản phẩm
              </p>

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >
                <tr>
                  <td
                    bgcolor="${colors.accentLight}"
                    style="
                      padding:10px 12px;
                      border-radius:4px;
                    "
                  >
                    <table
                      role="presentation"
                      width="100%"
                      cellpadding="0"
                      cellspacing="0"
                      border="0"
                    >
                      <tr>
                        <td style="
                          font-size:12px;
                          font-weight:700;
                          color:${colors.accent};
                        ">
                          Sản phẩm
                        </td>

                        <td align="right" style="
                          font-size:12px;
                          font-weight:700;
                          color:${colors.accent};
                        ">
                          Thành tiền
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                ${rows}
              </table>

              <!-- Price summary -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                bgcolor="${colors.surfaceMuted}"
                style="
                  margin-top:20px;
                  border:1px solid ${colors.border};
                  border-radius:8px;
                "
              >
                <tr>
                  <td style="padding:16px;">
                    <table
                      role="presentation"
                      width="100%"
                      cellpadding="0"
                      cellspacing="0"
                      border="0"
                    >
                      ${totalRows}

                      <tr>
                        <td
                          colspan="2"
                          style="padding:10px 0;"
                        >
                          <div style="
                            height:1px;
                            background:${colors.border};
                            font-size:0;
                          ">
                            &nbsp;
                          </div>
                        </td>
                      </tr>

                      <tr>
                        <td style="
                          font-size:14px;
                          font-weight:700;
                          color:${colors.brand};
                        ">
                          Tổng thanh toán
                        </td>

                        <td
                          align="right"
                          class="total-amount"
                          style="
                            font-size:25px;
                            font-weight:800;
                            color:${colors.accent};
                            white-space:nowrap;
                          "
                        >
                          ${currency.format(order.total)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Shipping information -->
              <h2 style="
                margin:28px 0 12px;
                font-size:18px;
                color:${colors.brand};
              ">
                Thông tin nhận hàng
              </h2>

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="
                  border:1px solid ${colors.border};
                  border-radius:8px;
                "
              >
                <tr>
                  <td style="padding:16px;">
                    <p style="
                      margin:0 0 3px;
                      font-size:12px;
                      color:${colors.muted};
                    ">
                      Người nhận
                    </p>

                    <p style="
                      margin:0 0 12px;
                      font-size:14px;
                      font-weight:700;
                    ">
                      ${escapeHtml(order.customerName)}
                    </p>

                    <p style="
                      margin:0 0 3px;
                      font-size:12px;
                      color:${colors.muted};
                    ">
                      Số điện thoại
                    </p>

                    <p style="
                      margin:0 0 12px;
                      font-size:14px;
                    ">
                      ${escapeHtml(order.phone)}
                    </p>

                    <p style="
                      margin:0 0 3px;
                      font-size:12px;
                      color:${colors.muted};
                    ">
                      Địa chỉ giao hàng
                    </p>

                    <p style="
                      margin:0;
                      font-size:14px;
                      line-height:1.7;
                      word-break:break-word;
                    ">
                      ${escapeHtml(address)}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Payment information -->
              <h2 style="
                margin:24px 0 12px;
                font-size:18px;
                color:${colors.brand};
              ">
                Thông tin thanh toán
              </h2>

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="
                  border:1px solid ${colors.border};
                  border-radius:8px;
                "
              >
                <tr>
                  <td style="padding:16px;">
                    <p style="
                      margin:0 0 4px;
                      font-size:14px;
                      font-weight:700;
                      color:${colors.text};
                    ">
                      ${escapeHtml(payment)}
                    </p>

                    <p style="
                      margin:0;
                      font-size:13px;
                      line-height:1.7;
                      color:${colors.muted};
                    ">
                      ${escapeHtml(paymentDescription)}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Next steps -->
              <h2 style="
                margin:28px 0 8px;
                font-size:18px;
                color:${colors.brand};
              ">
                Điều gì sẽ xảy ra tiếp theo?
              </h2>

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >
                ${renderStep(
                  1,
                  "Xác nhận đơn hàng",
                  "VOLT Store kiểm tra thông tin đơn hàng và tình trạng sản phẩm.",
                )}

                ${renderStep(
                  2,
                  "Chuẩn bị và đóng gói",
                  "Các linh kiện được chuẩn bị và đóng gói để vận chuyển.",
                )}

                ${renderStep(
                  3,
                  "Giao hàng đến bạn",
                  "Đơn hàng được bàn giao cho đơn vị vận chuyển.",
                )}
              </table>

              <!-- Support -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="
                  margin-top:24px;
                  border-top:1px solid ${colors.border};
                "
              >
                <tr>
                  <td
                    align="center"
                    style="padding:24px 8px 4px;"
                  >
                    <p style="
                      margin:0 0 6px;
                      font-size:15px;
                      font-weight:700;
                      color:${colors.brand};
                    ">
                      Bạn cần hỗ trợ?
                    </p>

                    <p style="
                      margin:0;
                      font-size:12px;
                      line-height:1.8;
                      color:${colors.muted};
                    ">
                      Vui lòng cung cấp mã đơn hàng khi liên hệ
                      với VOLT Store để được hỗ trợ nhanh hơn.
                    </p>

                    <p style="
                      margin:16px 0 0;
                      font-size:13px;
                      font-weight:600;
                    ">
                      Cảm ơn bạn đã đồng hành cùng VOLT Store!
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Brand footer -->
          <tr>
            <td
              align="center"
              bgcolor="${colors.brand}"
              style="
                padding:26px 20px;
                border-radius:0 0 12px 12px;
              "
            >
              <p style="
                margin:0 0 4px;
                font-size:19px;
                font-weight:800;
                letter-spacing:1px;
                color:#ffffff;
              ">
                VOLT Store
              </p>

              <p style="
                margin:0 0 16px;
                font-size:12px;
                color:#cbd5e1;
              ">
                Ý tưởng của bạn, bắt đầu từ đây.
              </p>

              <p style="
                margin:0 0 4px;
                font-size:11px;
                color:#94a3b8;
              ">
                Đây là email tự động tiếp nhận đơn hàng.
              </p>

              <p style="
                margin:0;
                font-size:11px;
                color:#94a3b8;
              ">
                &copy; ${new Date().getFullYear()} VOLT Store.
                Bảo lưu mọi quyền.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

