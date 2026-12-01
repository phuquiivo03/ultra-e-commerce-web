import type { CatalogCategory } from "./types";

export const catalogCategories: CatalogCategory[] = [
  {
    id: "passives",
    slug: "passives",
    name: "Linh kiện thụ động",
    parentId: "all",
    eyebrow: "ĐIỆN TRỞ & LINH KIỆN RỜI",
    description:
      "Chọn đúng giá trị, công suất và số lượng cho mạch điện của bạn.",
    icon: "cpu",
    family: "accessories",
  },
  {
    id: "tools",
    slug: "tools",
    name: "Dụng cụ điện tử",
    parentId: "all",
    eyebrow: "THỰC HÀNH & ĐO LƯỜNG",
    description: "Dụng cụ hàn và đo lường cho góc thực hành điện tử.",
    icon: "sliders",
    family: "accessories",
  },
  {
    id: "all",
    slug: "",
    name: "Tất cả linh kiện",
    eyebrow: "LINH KIỆN & ROBOTICS",
    description:
      "Từ mạch phát triển đến cảm biến và nguồn. Tìm đúng linh kiện cho dự án của bạn.",
    icon: "box",
  },
  {
    id: "development-boards",
    slug: "development-boards",
    name: "Mạch phát triển",
    parentId: "all",
    eyebrow: "LẬP TRÌNH & KẾT NỐI",
    description: "Mạch lập trình, shield và phụ kiện để hiện thực hóa ý tưởng.",
    icon: "cpu",
    family: "development",
  },
  {
    id: "arduino",
    slug: "arduino",
    name: "Arduino",
    parentId: "development-boards",
    eyebrow: "MẠCH PHÁT TRIỂN",
    description: "Mạch lập trình, shield và phụ kiện cho mọi dự án sáng tạo.",
    icon: "cpu",
    family: "development",
  },
  {
    id: "arduino-original",
    slug: "arduino-original",
    name: "Mạch Arduino chính hãng",
    parentId: "arduino",
    eyebrow: "ARDUINO",
    description: "Các dòng mạch phát triển Arduino chính hãng.",
    icon: "shield-check",
    family: "development",
  },
  {
    id: "arduino-compatible",
    slug: "arduino-compatible",
    name: "Mạch tương thích Arduino",
    parentId: "arduino",
    eyebrow: "ARDUINO",
    description: "Mạch phát triển tương thích hệ sinh thái Arduino.",
    icon: "cpu",
    family: "development",
  },
  {
    id: "arduino-shields",
    slug: "arduino-shields",
    name: "Arduino Shield",
    parentId: "arduino",
    eyebrow: "ARDUINO",
    description: "Mở rộng giao tiếp và chức năng cho mạch Arduino.",
    icon: "sliders",
    family: "development",
  },
  {
    id: "arduino-accessories",
    slug: "arduino-accessories",
    name: "Phụ kiện Arduino",
    parentId: "arduino",
    eyebrow: "ARDUINO",
    description: "Bộ học tập và phụ kiện kết nối cho Arduino.",
    icon: "box",
    family: "accessories",
  },
  {
    id: "esp32",
    slug: "esp32",
    name: "ESP32",
    parentId: "development-boards",
    eyebrow: "MẠCH PHÁT TRIỂN",
    description: "Mạch Wi-Fi, Bluetooth và IoT cho những kết nối thông minh.",
    icon: "wifi",
    family: "development",
  },
  {
    id: "sensors",
    slug: "sensors",
    name: "Cảm biến",
    parentId: "all",
    eyebrow: "CẢM BIẾN & ĐO LƯỜNG",
    description:
      "Đọc dữ liệu môi trường, chuyển động và khoảng cách cho dự án của bạn.",
    icon: "sliders",
    family: "sensors",
  },
  {
    id: "power",
    slug: "power",
    name: "Module nguồn",
    parentId: "all",
    eyebrow: "NGUỒN & PHỤ KIỆN",
    description:
      "Giảm áp, tăng áp và sạc pin. Chọn nguồn đúng với yêu cầu của mạch.",
    icon: "box",
    family: "power",
  },
];

export function getCatalogCategory(slug = "") {
  return catalogCategories.find((category) => category.slug === slug);
}

export function catalogCategoryHref(category: CatalogCategory) {
  return category.slug ? `/products/${category.slug}` : "/products";
}

export function getCategoryChildren(categoryId: string) {
  return catalogCategories.filter(
    (category) => category.parentId === categoryId,
  );
}

export function getCategoryDescendants(categoryId: string): string[] {
  return [
    categoryId,
    ...getCategoryChildren(categoryId).flatMap((category) =>
      getCategoryDescendants(category.id),
    ),
  ];
}

export function getCategoryAncestors(
  category: CatalogCategory,
): CatalogCategory[] {
  const parent = catalogCategories.find(
    (item) => item.id === category.parentId,
  );
  return parent ? [...getCategoryAncestors(parent), parent] : [];
}
