import type { CatalogFamily, CatalogSort } from "./types";

export const PAGE_SIZE = 24;

export const priceRanges = [
  { value: "under-100k", label: "Dưới 100.000₫", min: 0, max: 100000 },
  {
    value: "100k-300k",
    label: "100.000₫ – dưới 300.000₫",
    min: 100000,
    max: 300000,
  },
  {
    value: "300k-500k",
    label: "300.000₫ – dưới 500.000₫",
    min: 300000,
    max: 500000,
  },
  {
    value: "500k-1m",
    label: "500.000₫ – 1.000.000₫",
    min: 500000,
    max: 1000001,
  },
  { value: "over-1m", label: "Trên 1.000.000₫", min: 1000001, max: Infinity },
];

export const sortOptions: { value: CatalogSort; label: string }[] = [
  { value: "relevance", label: "Phù hợp nhất" },
  { value: "newest", label: "Mới nhất" },
  { value: "popular", label: "Bán chạy nhất (mẫu)" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
  { value: "name_asc", label: "Tên A–Z" },
];

export const originLabels = {
  unverified: "Chưa xác minh",
  original: "Chính hãng",
  compatible: "Tương thích",
};

export const technicalColumns: Record<
  CatalogFamily | "shields",
  { key: string; label: string }[]
> = {
  development: [
    { key: "mcu", label: "Vi điều khiển" },
    { key: "flash", label: "Flash" },
    { key: "logic", label: "Điện áp logic" },
    { key: "connectivity", label: "Kết nối" },
    { key: "gpio", label: "Số chân GPIO" },
  ],
  sensors: [
    { key: "measurement", label: "Đại lượng đo" },
    { key: "protocol", label: "Giao thức giao tiếp" },
    { key: "operating_voltage", label: "Điện áp hoạt động" },
  ],
  power: [
    { key: "supply", label: "Loại nguồn" },
    { key: "input", label: "Điện áp đầu vào" },
    { key: "output", label: "Điện áp đầu ra" },
    { key: "current", label: "Dòng điện" },
  ],
  accessories: [
    { key: "interface", label: "Giao tiếp" },
    { key: "compatibility", label: "Tương thích" },
  ],
  shields: [
    { key: "interface", label: "Giao tiếp" },
    { key: "logic", label: "Điện áp logic" },
    { key: "compatibility", label: "Tương thích" },
  ],
};
