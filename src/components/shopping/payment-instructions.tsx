import { Icon } from "@/components/ui/icon";
export function PaymentInstructions({
  compact = false,
}: {
  compact?: boolean;
}) {
  const steps = compact
    ? ["Quét mã QR.", "Chuyển khoản.", "Bộ phận kỹ thuật kiểm tra và xác nhận"]
    : [
        "Mở ứng dụng ngân hàng và quét mã QR.",
        "Kiểm tra người nhận, số tiền và nội dung chuyển khoản.",
        "Click vào 'Tôi đã chuyển khoản'",
      ];
  return (
    <ol
      className={`vietqr-instructions${compact ? " vietqr-instructions--compact" : ""}`}
    >
      {steps.map((step, index) => (
        <li key={step}>
          <span>{index + 1}</span>
          <Icon
            name={
              index === 0
                ? "credit-card"
                : index === 1
                  ? "shield-check"
                  : "headphones"
            }
            size={18}
          />
          <p>{step}</p>
        </li>
      ))}
    </ol>
  );
}
