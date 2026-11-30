import { cache } from "react";
import type { IconName } from "@/components/ui/icon";
import { categories, categoryHref } from "@/data/storefront";

export type CategoryNode = {
  id: string;
  name: string;
  href: string;
  icon?: IconName;
  children?: CategoryNode[];
};

function collection(
  parent: string,
  id: string,
  name: string,
  query: string,
  children?: CategoryNode[],
): CategoryNode {
  const params = new URLSearchParams({ category: parent, q: query });
  return {
    id,
    name,
    href: `/?${params.toString()}#san-pham-moi`,
    ...(children?.length ? { children } : {}),
  };
}

// The store owner authorized this hierarchy, generated from the existing sample
// catalogue. All nodes use supported category + keyword filters on the same route.
// Categories with no relevant products remain leaves instead of empty flyouts.
const childCategories: Record<string, CategoryNode[]> = {
  "Mạch & Module": [
    collection("Mạch & Module", "esp32", "ESP32 & IoT", "ESP32", [
      collection("Mạch & Module", "esp32-s3", "Mạch ESP32-S3", "ESP32-S3"),
      collection(
        "Mạch & Module",
        "wifi-bluetooth",
        "WiFi & Bluetooth",
        "WiFi Bluetooth",
      ),
    ]),
    collection("Mạch & Module", "arduino", "Arduino & kit học tập", "Arduino", [
      collection(
        "Mạch & Module",
        "arduino-starter",
        "Kit khởi đầu Arduino",
        "Arduino",
      ),
    ]),
    collection("Mạch & Module", "displays", "Màn hình & hiển thị", "OLED", [
      collection("Mạch & Module", "oled", "Màn hình OLED 1.3 inch", "OLED 1.3"),
      collection("Mạch & Module", "i2c", "Module giao tiếp I²C", "I2C"),
    ]),
  ],
  "Cảm biến": [
    collection("Cảm biến", "environment", "Cảm biến môi trường", "môi trường", [
      collection("Cảm biến", "bme680", "Cảm biến BME680", "BME680"),
    ]),
    collection("Cảm biến", "wireless", "Kết nối không dây", "LoRa", [
      collection("Cảm biến", "lora", "Module LoRa", "LoRa"),
      collection("Cảm biến", "lora-915", "LoRa 915MHz", "915MHz"),
    ]),
  ],
  Robotics: [
    collection("Robotics", "balance-robot", "Robot tự cân bằng", "tự cân bằng"),
    collection("Robotics", "stem-kit", "Kit học tập STEM", "STEM"),
  ],
  "Dụng cụ": [
    collection("Dụng cụ", "measurement", "Đo lường & kiểm thử", "TRMS", [
      collection("Dụng cụ", "multimeter", "Đồng hồ vạn năng", "đồng hồ"),
    ]),
    collection("Dụng cụ", "soldering", "Hàn & sửa chữa", "trạm hàn", [
      collection("Dụng cụ", "usb-solder", "Trạm hàn USB-C", "USB-C"),
      collection("Dụng cụ", "90w-solder", "Trạm hàn 90W", "90W"),
    ]),
  ],
};

// React cache deduplicates this lightweight server read across header and hero.
export const getCategoryTree = cache((): CategoryNode[] =>
  categories.map((category) => ({
    id: category.filter,
    name: category.name,
    href: categoryHref(category.filter),
    icon: category.icon,
    ...(childCategories[category.filter]
      ? { children: childCategories[category.filter] }
      : {}),
  })),
);
