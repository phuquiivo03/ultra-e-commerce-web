import type { ProductArt } from "@/data/storefront";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";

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
  image?: string;
  compact?: boolean;
  label?: string;
  placeholder?: boolean;
  priority?: boolean;
};

export function ProductIllustration({
  art,
  image,
  compact = false,
  label,
  placeholder = false,
  priority = false,
}: ProductIllustrationProps) {
  return (
    <div
      aria-label={label ?? labels[art]}
      className={`product-art product-art--${art}${compact ? " product-art--compact" : ""}`}
      role="img"
    >
      {image ? (
        <Image
          alt=""
          className="product-art__image"
          fill
          preload={priority}
          sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
          src={image}
        />
      ) : placeholder ? (
        <div className="product-art__placeholder">
          <Icon name="cpu" size={36} strokeWidth={1.2} />
          <span>Ảnh đang cập nhật</span>
        </div>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
