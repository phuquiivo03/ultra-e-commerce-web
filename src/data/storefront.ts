import type { IconName } from "@/components/ui/icon";

export type ProductCategory =
  "Mạch & Module" | "Cảm biến" | "Dụng cụ" | "Robotics";
export type ProductArt =
  | "controller"
  | "sensor"
  | "meter"
  | "robot"
  | "display"
  | "solder"
  | "wifi"
  | "starter";

export type PricingTier = { minimum: number; price: number; originalPrice?: number };
export type PurchaseRules = {
  sellingUnit?: string;
  minimumQuantity?: number;
  quantityStep?: number;
  pricingTiers?: PricingTier[];
};

export type Product = PurchaseRules & {
  databaseId?: string;
  variantId?: string;
  dataVerified?: boolean;
  id: string;
  name: string;
  tags?: string[];
  brand: string;
  category: ProductCategory;
  price: number;
  discountPercent?: number;
  originalPrice?: number;
  originalPriceMax?: number;
  priceMax?: number;
  image: string;
  sourceUrl: string;
  detailHref?: string;
  variantLabel?: string;
  requiresVariantSelection?: boolean;
  mpn?: string;
  availability: "in-stock" | "out-of-stock";
  specifications?: string[];
  sku?: string;
  stock?: number;
  art: ProductArt;
};

export const categories: {
  name: string;
  detail: string;
  icon: IconName;
  filter: string;
}[] = [
  {
    name: "Mạch phát triển",
    detail: "Arduino, ESP32, Raspberry Pi",
    icon: "cpu",
    filter: "Mạch & Module",
  },
  {
    name: "Cảm biến & đo lường",
    detail: "Môi trường, chuyển động, khoảng cách",
    icon: "wifi",
    filter: "Cảm biến",
  },
  {
    name: "Robot & STEM",
    detail: "Kit học tập, động cơ và khung robot",
    icon: "robot",
    filter: "Robotics",
  },
  {
    name: "Dụng cụ điện tử",
    detail: "Máy đo, hàn và thiết bị lab",
    icon: "sliders",
    filter: "Dụng cụ",
  },
  {
    name: "Nguồn & phụ kiện",
    detail: "Adapter, pin, dây nối, connector",
    icon: "box",
    filter: "Nguồn & phụ kiện",
  },
];

export function categoryHref(filter: string) {
  return `/?category=${encodeURIComponent(filter)}#san-pham-moi`;
}

// Snapshot of public product data from Hshop.vn, fetched on 2026-12-01.
// Prices and availability should be refreshed before using this catalogue in production.
export const products: Product[] = [
  {
    id: "esp32-wroom-32e",
    name: "Mạch thu phát Wifi BLE SoC ESP32 ESP-WROOM-32E chính hãng Espressif",
    brand: "Espressif",
    category: "Mạch & Module",
    price: 108000,
    image: "/products/esp32-wroom-32e.jpg",
    sourceUrl: "https://hshop.vn/mach-thu-phat-wifi-ble-soc-esp32-v1",
    availability: "in-stock",
    sku: "HS0908VB",
    art: "controller",
    specifications: ["ESP32-WROOM-32E", "WiFi 802.11b/g/n", "Bluetooth 4.2"],
  },
  {
    id: "hc-sr04",
    name: "Cảm biến siêu âm Ultrasonic HC-SR04",
    brand: "Chưa cập nhật",
    category: "Cảm biến",
    price: 27000,
    image: "/products/hc-sr04.jpg",
    sourceUrl: "https://hshop.vn/cam-bien-sieu-am-srf04",
    availability: "in-stock",
    sku: "HS0247V",
    art: "sensor",
    specifications: ["5VDC", "Echo / Trigger", "2~450cm"],
  },
  {
    id: "oled-096-i2c",
    name: "Màn hình OLED 0.96 inch giao tiếp I2C",
    brand: "Chưa cập nhật",
    category: "Mạch & Module",
    price: 65000,
    image: "/products/oled-096-i2c.jpg",
    sourceUrl: "https://hshop.vn/lcd-oled-trang-0-96-inch-i2c",
    availability: "in-stock",
    sku: "HS0617V",
    art: "display",
    specifications: ["SSD1315", "128 x 64 pixels", "3.3~5VDC"],
  },
  {
    id: "multimeter",
    name: "Đồng hồ đa năng VOM Digital Multimeter Victor VC890C+",
    brand: "Victor",
    category: "Dụng cụ",
    price: 486000,
    image: "/products/victor-vc890c.jpg",
    sourceUrl: "https://hshop.vn/dong-ho-da-nang-victor-vc890c",
    availability: "in-stock",
    sku: "HS0482V",
    art: "meter",
    specifications: ["True RMS", "DC 1000V / AC 750V", "1999 counts"],
  },
  {
    id: "tt-motor-65mm",
    name: "Bộ động cơ DC giảm tốc TT Motor kèm bánh xe nhựa 65mm",
    brand: "Chưa cập nhật",
    category: "Robotics",
    price: 35000,
    image: "/products/tt-motor-65mm.jpg",
    sourceUrl:
      "https://hshop.vn/bo-dong-co-dc-giam-toc-tt-motor-kem-banh-xe-nhua-65mm",
    availability: "in-stock",
    sku: "HS0462V",
    art: "robot",
    specifications: ["Tỉ số truyền 1:48", "3~9VDC", "Bánh xe 65mm"],
  },
  {
    id: "solder-station",
    name: "Trạm hàn di động FNIRSI DWS-P2 F245 100W",
    brand: "FNIRSI",
    category: "Dụng cụ",
    price: 2862000,
    image: "/products/fnirsi-dws-p2.png",
    sourceUrl:
      "https://hshop.vn/tram-han-di-dong-fnirsi-dws-p2-f245-100w-portable-soldering-station-18650-battery-212-842",
    availability: "in-stock",
    sku: "HS2514V",
    art: "solder",
    specifications: ["100W", "USB-C PD 20V", "100~450°C"],
  },
  {
    id: "wio-e5-mini",
    name: "Kit phát triển LoRa 868/915MHz Wio-E5 mini",
    brand: "Seeed Studio",
    category: "Mạch & Module",
    price: 450000,
    image: "/products/wio-e5-mini.jpg",
    sourceUrl:
      "https://hshop.vn/mach-lora-e5-mini-stm32wle5jc-dev-board-arm-cortex-m4-and-sx126x-embedded-supports-lorawan",
    availability: "in-stock",
    sku: "HS1429V",
    art: "wifi",
    specifications: ["Wio-E5 / STM32WLE5JC", "868/915MHz", "USB Type-C"],
  },
  {
    id: "arduino-uno-r3",
    name: "Arduino Uno R3 chính hãng (Original - Made in Italy)",
    brand: "Arduino.cc",
    category: "Mạch & Module",
    price: 756000,
    image: "/products/arduino-uno-r3.jpg",
    sourceUrl:
      "https://hshop.vn/arduino-uno-rev3-chinh-hang-original-made-in-italy",
    availability: "out-of-stock",
    sku: "HS0056V",
    art: "starter",
    specifications: ["ATmega328P", "5VDC", "14 Digital I/O"],
  },
];

export const reviews = [
  {
    quote:
      "Mình chọn được đúng module cần dùng nhờ phần mô tả rất rõ. Đóng gói kỹ, giao hàng cũng nhanh.",
    name: "Minh Anh",
    role: "Sinh viên Kỹ thuật",
    initials: "MA",
    color: "mint",
  },
  {
    quote:
      "Có gì chưa rõ đều được tư vấn tận tình, kể cả cách nối mạch và chọn nguồn cho project.",
    name: "Quốc Bảo",
    role: "Maker & Robotics",
    initials: "QB",
    color: "peach",
  },
  {
    quote:
      "Nhiều linh kiện hay, giá hợp lý. Mình đã mua đồ cho cả nhóm làm đồ án ở đây.",
    name: "Thảo Vy",
    role: "Giảng viên STEM",
    initials: "TV",
    color: "lavender",
  },
];

export const brands = [
  "Arduino.cc",
  "Espressif",
  "FNIRSI",
  "Seeed Studio",
  "Victor",
];
