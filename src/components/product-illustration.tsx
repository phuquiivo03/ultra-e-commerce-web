import type { ProductArt } from "@/data/storefront";

const labels: Record<ProductArt, string> = {
  controller: "Mạch điều khiển vi xử lý",
  sensor: "Module cảm biến môi trường",
  meter: "Thiết bị đo điện tử",
  robot: "Bộ kit xe robot",
  display: "Màn hình OLED",
  solder: "Trạm hàn điện tử",
  wifi: "Module kết nối không dây",
  starter: "Bộ kit Arduino khởi đầu",
};

const chipLabels: Record<ProductArt, string> = {
  controller: "ESP32-S3",
  sensor: "BME680",
  meter: "TRMS",
  robot: "STEM",
  display: "OLED",
  solder: "90W",
  wifi: "LoRa",
  starter: "Arduino",
};

type ProductIllustrationProps = {
  art: ProductArt;
  compact?: boolean;
};

export function ProductIllustration({
  art,
  compact = false,
}: ProductIllustrationProps) {
  return (
    <div
      aria-label={labels[art]}
      className={`product-art product-art--${art}${compact ? " product-art--compact" : ""}`}
      role="img"
    >
      <div className="art-orbit art-orbit--one" />
      <div className="art-orbit art-orbit--two" />
      <div className="art-device">
        <span className="art-device__edge" />
        <span className="art-device__chip">{chipLabels[art]}</span>
        <span className="art-device__detail art-device__detail--one" />
        <span className="art-device__detail art-device__detail--two" />
        <span className="art-device__detail art-device__detail--three" />
        <span className="art-device__port" />
        <span className="art-device__port art-device__port--two" />
      </div>
      <span className="art-label">{art.toUpperCase()} / 01</span>
    </div>
  );
}
