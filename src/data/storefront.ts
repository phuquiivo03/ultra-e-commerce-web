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

export type Product = {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  price: number;
  oldPrice?: number;
  rating: number;
  reviews: number;
  badge?: string;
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

export const products: Product[] = [
  {
    id: "esp32-s3",
    name: "Mạch phát triển ESP32-S3 WiFi & Bluetooth",
    brand: "Maker Lab",
    category: "Mạch & Module",
    price: 189000,
    oldPrice: 229000,
    rating: 4.9,
    reviews: 28,
    badge: "-17%",
    art: "controller",
    specifications: ["ESP32-S3", "WiFi", "Bluetooth"],
  },
  {
    id: "sensor-kit",
    name: "Bộ cảm biến môi trường đa năng BME680",
    brand: "DFRobot",
    category: "Cảm biến",
    price: 325000,
    rating: 4.8,
    reviews: 16,
    badge: "Mới về",
    art: "sensor",
    specifications: ["BME680", "Cảm biến môi trường"],
  },
  {
    id: "multimeter",
    name: "Đồng hồ vạn năng kỹ thuật số Mini TRMS",
    brand: "FNIRSI",
    category: "Dụng cụ",
    price: 890000,
    oldPrice: 1050000,
    rating: 4.9,
    reviews: 42,
    badge: "Bán chạy",
    art: "meter",
    specifications: ["Mini TRMS", "Kỹ thuật số"],
  },
  {
    id: "robot-car",
    name: "Kit xe robot 2 bánh tự cân bằng STEM",
    brand: "MakerEdu",
    category: "Robotics",
    price: 645000,
    rating: 4.7,
    reviews: 19,
    art: "robot",
    specifications: ["2 bánh", "Tự cân bằng", "STEM"],
  },
  {
    id: "oled-display",
    name: "Màn hình OLED 1.3 inch giao tiếp I²C",
    brand: "Waveshare",
    category: "Mạch & Module",
    price: 165000,
    rating: 4.8,
    reviews: 31,
    art: "display",
    specifications: ["OLED 1.3 inch", "I²C"],
  },
  {
    id: "solder-station",
    name: "Trạm hàn nhiệt độ điều chỉnh 90W USB-C",
    brand: "FNIRSI",
    category: "Dụng cụ",
    price: 1290000,
    oldPrice: 1490000,
    rating: 4.9,
    reviews: 12,
    badge: "-13%",
    art: "solder",
    specifications: ["90W", "USB-C", "Điều chỉnh nhiệt độ"],
  },
  {
    id: "wifi-module",
    name: "Module giao tiếp không dây LoRa 915MHz",
    brand: "Seeed Studio",
    category: "Cảm biến",
    price: 275000,
    rating: 4.6,
    reviews: 8,
    art: "wifi",
    specifications: ["LoRa", "915MHz"],
  },
  {
    id: "starter-kit",
    name: "Bộ khởi đầu Arduino cho người mới học lập trình",
    brand: "Arduino",
    category: "Mạch & Module",
    price: 790000,
    oldPrice: 920000,
    rating: 5.0,
    reviews: 54,
    badge: "Được yêu thích",
    art: "starter",
    specifications: ["Arduino", "Kit học lập trình"],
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
  "Arduino",
  "DFRobot",
  "Raspberry Pi",
  "Seeed Studio",
  "Waveshare",
  "FNIRSI",
];
