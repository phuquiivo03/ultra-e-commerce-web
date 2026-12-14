// Deterministic FRONTEND DEMONSTRATIONS, never a production inventory or compatibility source.
import { mockCatalogProducts } from "@/data/catalog/mock-products";
import { products as homepageProducts } from "@/data/storefront";
import { catalogCategories } from "@/data/catalog/mock-categories";
import { specificationText } from "@/lib/catalog";
import type { CatalogProduct } from "@/data/catalog/types";
import type { ProductDetail, Specification } from "./types";

const labels: Record<string, string> = {
  mcu: "Vi điều khiển",
  logic: "Điện áp logic",
  flash: "Bộ nhớ Flash",
  gpio: "GPIO",
  connectivity: "Kết nối",
  measurement: "Đại lượng đo",
  protocol: "Giao tiếp",
  operating_voltage: "Nguồn hoạt động",
  interface: "Giao diện",
  compatibility: "Tương thích",
  input_voltage: "Điện áp vào",
  output_voltage: "Điện áp ra",
  current: "Dòng điện",
  supply: "Chức năng",
};
function adapt(product: CatalogProduct): ProductDetail {
  const rows: Specification[] = Object.entries(product.technicalSpecs).map(
    ([key, value]) => ({
      label: labels[key] ?? key,
      value: specificationText(value),
    }),
  );
  return {
    ...product,
    sku: product.sku ?? product.id,
    demo: true,
    detailHref: `/products/${product.categoryId}/${product.slug}`,
    images: product.image
      ? [
          {
            src: product.image,
            alt: product.name,
            caption: "Ảnh sản phẩm từ danh mục hiện có",
          },
        ]
      : [],
    sellingUnit: product.sellingUnit ?? "cái",
    keySpecifications: rows.slice(0, 6),
    specificationGroups: rows.length
      ? [{ title: "Thông tin kỹ thuật", rows }]
      : [],
    description: [
      `${product.name}. ${product.specifications?.join(" · ") ?? ""}.`,
      "Thông tin bên dưới sử dụng bộ dữ liệu giao diện mẫu. Hãy xác nhận mã linh kiện, phiên bản và yêu cầu điện trước khi đưa vào thiết kế.",
    ],
    packageContents: [],
    ...(product.variants?.length
      ? {
          variantDimensions: [
            {
              key: "version",
              label: "Phiên bản",
              options: product.variants.map((variant) => variant.label),
            },
          ],
          // Do not carry base specifications into a variant whose technical details are unknown.
          variantContent: Object.fromEntries(
            product.variants.map((variant) => [
              variant.id,
              {
                sku: `${product.sku}-${variant.id.toUpperCase()}`,
                keySpecifications: [
                  { label: "Phiên bản", value: variant.label },
                ],
                specificationGroups: [
                  {
                    title: "Phiên bản đã chọn",
                    rows: [{ label: "Cấu hình", value: variant.label }],
                  },
                ],
              },
            ]),
          ),
        }
      : {}),
  };
}
const extras: CatalogProduct[] = [
  {
    id: "demo-resistor-10k",
    slug: "resistor-10k",
    name: "Điện trở màng carbon 10kΩ ±5%",
    brand: "Linh kiện phổ thông",
    category: "Mạch & Module",
    categoryId: "passives",
    origin: "compatible",
    comparisonGroup: "accessories",
    art: "controller",
    price: 500,
    stock: 2000,
    image: "",
    sourceUrl: "",
    sku: "MM-R10K",
    availability: "in-stock",
    createdAt: "2026-12-01",
    popularity: 0,
    technicalSpecs: { resistance: "10kΩ", tolerance: "±5%", power: "1/4W" },
    specifications: ["10kΩ", "±5%", "1/4W"],
    variants: [
      {
        id: "10k-025",
        label: "10kΩ / 1/4W",
        price: 500,
        stock: 2000,
        options: { resistance: "10kΩ", power: "1/4W" },
      },
      {
        id: "1k-025",
        label: "1kΩ / 1/4W",
        price: 500,
        stock: 1000,
        options: { resistance: "1kΩ", power: "1/4W" },
      },
      {
        id: "10k-05",
        label: "10kΩ / 1/2W",
        price: 800,
        stock: 50,
        options: { resistance: "10kΩ", power: "1/2W" },
        pricingTiers: [
          { minimum: 20, price: 700 },
          { minimum: 50, price: 600 },
        ],
      },
    ],
  },
  {
    id: "demo-jumper-wires",
    slug: "jumper-wires",
    name: "Dây jumper đực–đực 20cm (bộ 40 dây)",
    brand: "Linh kiện phổ thông",
    category: "Mạch & Module",
    categoryId: "arduino-accessories",
    origin: "compatible",
    comparisonGroup: "accessories",
    art: "starter",
    price: 25000,
    stock: 60,
    image: "",
    sourceUrl: "",
    sku: "MM-JUMPER-MM40",
    availability: "in-stock",
    createdAt: "2026-12-01T00:00:00.000Z",
    popularity: 0,
    technicalSpecs: {
      interface: "Đực–đực / 2.54mm",
      length: "20cm",
      package: "40 dây",
    },
    specifications: ["Đực–đực", "20cm", "Bộ 40 dây"],
    sellingUnit: "bộ",
  },
  {
    id: "demo-soldering-station",
    slug: "soldering-station",
    name: "Trạm hàn điều chỉnh nhiệt độ 60W",
    brand: "Dụng cụ thực hành",
    category: "Dụng cụ",
    categoryId: "tools",
    origin: "compatible",
    comparisonGroup: "accessories",
    art: "solder",
    price: 650000,
    stock: 8,
    image: "",
    sourceUrl: "",
    sku: "MM-TOOL-60W",
    availability: "in-stock",
    createdAt: "2026-12-01",
    popularity: 0,
    technicalSpecs: {
      power: "60W",
      input: "220V AC",
      temperature: "200–480°C",
    },
    specifications: ["60W", "220V AC", "200–480°C"],
  },
];
// Additional resistance uses the same variant contract and purchase rules.
extras[0].variants!.push({
  id: "220-025",
  label: "220Ω / 1/4W",
  price: 500,
  stock: 800,
  options: { resistance: "220Ω", power: "1/4W" },
});
// Existing homepage products also receive canonical technical detail routes.
const homepageExtras: CatalogProduct[] = homepageProducts
  .filter(
    (product) =>
      !mockCatalogProducts.some(
        (item) =>
          item.slug === product.id ||
          (item.image && item.image === product.image),
      ),
  )
  .map((product) => ({
    ...product,
    slug: product.id,
    categoryId:
      product.category === "Cảm biến"
        ? "sensors"
        : product.category === "Dụng cụ"
          ? "tools"
          : "arduino-accessories",
    origin: "compatible",
    comparisonGroup: "accessories",
    stock: product.availability === "out-of-stock" ? 0 : 20,
    technicalSpecs: Object.fromEntries(
      (product.specifications ?? []).map((value, index) => [
        `Thông số ${index + 1}`,
        value,
      ]),
    ),
    createdAt: "2026-12-01T00:00:00.000Z",
    popularity: 0,
  }));
const base = [...mockCatalogProducts, ...extras, ...homepageExtras].map(adapt);
function configure(slug: string, content: Partial<ProductDetail>) {
  const index = base.findIndex((product) => product.slug === slug);
  if (index < 0) throw new Error(`Missing detail fixture: ${slug}`);
  base[index] = { ...base[index], ...content };
}
const board = base.find((product) => product.slug === "esp32-s3-wroom")!;
const boardPhoto = board.images[0];
const diagrams = (revision: string) => [
  {
    src: `/products/diagrams/esp32-${revision}.svg`,
    alt: `Sơ đồ chức năng kết nối nguồn và UART ESP32-S3-WROOM-1 ${revision.toUpperCase()}, không thể hiện vị trí pad`,
    caption: `ESP32-S3-WROOM-1 ${revision.toUpperCase()} · Sơ đồ chức năng minh họa, không phải vị trí pad`,
    diagram: true,
  },
];
const boardGroups = (flash: string, ram: string) => [
  {
    title: "Vi xử lý và bộ nhớ",
    rows: [
      { label: "Vi điều khiển", value: "ESP32-S3" },
      { label: "Flash", value: flash },
      { label: "PSRAM", value: ram },
    ],
  },
  {
    title: "Nguồn điện và giao tiếp",
    rows: [
      { label: "Điện áp logic", value: "3.3V" },
      { label: "Kết nối", value: "Wi-Fi / Bluetooth LE" },
      {
        label: "Nạp chương trình",
        value: "UART / USB (cần mạch kết nối phù hợp)",
      },
    ],
  },
];
configure("esp32-s3-wroom", {
  chipManufacturer: "Espressif",
  boardManufacturer: undefined,
  mpn: "ESP32-S3-WROOM-1-N8",
  description: [
    "ESP32-S3-WROOM-1 là module vi điều khiển có kết nối Wi-Fi và Bluetooth LE, phù hợp để tích hợp vào thiết kế IoT. Đây là module hàn lên PCB, không phải board DevKit có sẵn cổng USB.",
    "Chọn dung lượng Flash và PSRAM theo nhu cầu firmware, giao diện và xử lý dữ liệu. Khi thử nghiệm, cần bo chuyển module hoặc PCB phù hợp cùng nguồn 3.3V ổn định; không cắm trực tiếp module này lên breadboard.",
  ],
  features: [
    "Kết nối Wi-Fi và Bluetooth LE trong một module",
    "Hai cấu hình bộ nhớ để lựa chọn",
    "Có thể phát triển với ESP-IDF; cần chọn đúng cấu hình module",
  ],
  applications: [
    "Thiết bị IoT và giám sát môi trường",
    "Giao diện điều khiển và nguyên mẫu phần cứng nhúng",
  ],
  images: [boardPhoto, ...diagrams("n8")],
  diagrams: diagrams("n8"),
  keySpecifications: [
    { label: "Vi điều khiển", value: "ESP32-S3" },
    { label: "Flash / PSRAM", value: "8 MB / không có" },
    { label: "Điện áp logic", value: "3.3V" },
    { label: "Không dây", value: "Wi-Fi / Bluetooth LE" },
  ],
  specificationGroups: boardGroups("8 MB", "Không có"),
  warnings: [
    "Logic 3.3V: không nối trực tiếp tín hiệu 5V vào GPIO.",
    "Module dạng SMD, cần PCB hoặc bo chuyển tương thích. Cáp USB đơn lẻ không đủ để nạp chương trình.",
  ],
  packageContents: ["1 module ESP32-S3-WROOM-1 theo cấu hình đã chọn"],
  excludedItems: ["PCB / bo chuyển module", "Nguồn 3.3V, mạch nạp và cáp USB"],
  compatibleSlugs: ["resistor-10k"],
  relatedSlugs: ["esp32-wroom-32e", "xiao-esp32s3", "esp32-c6-devkit"],
  variantContent: Object.fromEntries(
    ["n8", "n16r8", "n4"].map((id) => {
      const flash = id === "n16r8" ? "16 MB" : id === "n4" ? "4 MB" : "8 MB";
      return [
        id,
        {
          sku: `${board.sku}-${id.toUpperCase()}`,
          mpn: `ESP32-S3-WROOM-1-${id.toUpperCase()}`,
          images: [boardPhoto, ...diagrams(id)],
          diagrams: diagrams(id),
          keySpecifications: [
            { label: "Vi điều khiển", value: "ESP32-S3" },
            { label: "Flash", value: flash },
            { label: "PSRAM", value: id === "n16r8" ? "8 MB" : "Không có" },
            { label: "Logic", value: "3.3V" },
          ],
          specificationGroups: boardGroups(
            flash,
            id === "n16r8" ? "8 MB" : "Không có",
          ),
          packageContents: [`1 module ESP32-S3-WROOM-1-${id.toUpperCase()}`],
          compatibleSlugs:
            id === "n16r8" ? ["resistor-10k", "dht11"] : ["resistor-10k"],
          documents: [
            {
              title: `Ghi chú tích hợp ${id.toUpperCase()}`,
              description:
                "Tài liệu demo đi kèm fixture, không thay thế datasheet hãng.",
              format: "TXT",
              source: "VOLT Store · dữ liệu mẫu",
              revision: id.toUpperCase(),
              href: `/product-resources/esp32-${id}.txt`,
              download: true,
            },
            {
              title: `Datasheet hãng · ${id.toUpperCase()}`,
              description: "Chưa cấu hình URL datasheet cho bản mẫu.",
              format: "PDF",
              source: "Chưa có tài nguyên",
            },
          ],
          minimumQuantity: 1,
          quantityStep: 1,
        },
      ];
    }),
  ),
  tutorials: [
    {
      title: "Chuẩn bị trước khi cấp nguồn",
      description: "Hướng dẫn minh họa · mức cơ bản",
      steps: [
        "Xác nhận mã module và footprint trong datasheet chính thức trước khi thiết kế PCB.",
        "Dùng nguồn 3.3V và nối chung GND; kiểm tra cực tính khi chưa cấp điện.",
        "Thiết lập công cụ và chọn đúng dung lượng Flash / PSRAM theo cấu hình đã mua.",
      ],
      language: "C · ESP-IDF",
      code: '#include "esp_log.h"\n\nvoid app_main(void) {\n    ESP_LOGI("demo", "Hello ESP32-S3");\n}\n',
    },
  ],
  questions: [
    {
      question: "Module này có cắm cáp USB để nạp trực tiếp không?",
      answer:
        "Không. Đây là module SMD, không phải DevKit. Cần PCB hoặc bo chuyển phù hợp và mạch kết nối nạp chương trình.",
    },
    {
      question: "N8 khác N16R8 ở điểm nào?",
      answer:
        "Trong bộ dữ liệu mẫu, N8 có Flash 8 MB; N16R8 có Flash 16 MB và PSRAM 8 MB. Cần chọn cấu hình bộ nhớ tương ứng trong công cụ phát triển.",
    },
  ],
});
const resistor = base.find((product) => product.slug === "resistor-10k")!;
configure("resistor-10k", {
  explicitSelection: true,
  sellingUnit: "cái",
  minimumQuantity: 10,
  quantityStep: 10,
  pricingTiers: [
    { minimum: 10, price: 450 },
    { minimum: 100, price: 350 },
    { minimum: 1000, price: 250 },
  ],
  variantDimensions: [
    {
      key: "resistance",
      label: "Giá trị điện trở",
      options: ["10kΩ", "1kΩ", "220Ω"],
    },
    { key: "power", label: "Công suất", options: ["1/4W", "1/2W"] },
  ],
  description: [
    "Điện trở màng carbon dạng cắm, dùng để hạn dòng và phân áp trong các mạch thực hành. Chọn đồng thời giá trị điện trở và công suất trước khi mua.",
    "Đơn vị mua là cái; tối thiểu 10 cái và tăng theo 10. Giá theo số lượng áp dụng riêng cho cấu hình đã chọn, không cộng gộp các giá trị điện trở.",
  ],
  packageContents: [
    "Điện trở rời theo đúng số lượng mua (không phải gói 100 cái)",
  ],
  keySpecifications: [],
  specificationGroups: [],
  variantContent: Object.fromEntries(
    resistor.variants!.map((variant) => [
      variant.id,
      {
        sku: `MM-R-${variant.id.toUpperCase()}`,
        keySpecifications: [
          { label: "Điện trở", value: variant.options!.resistance },
          { label: "Công suất", value: variant.options!.power },
          { label: "Sai số", value: "±5%" },
          { label: "Kiểu chân", value: "Dạng cắm (axial)" },
        ],
        specificationGroups: [
          {
            title: "Đặc tính điện",
            rows: [
              {
                label: "Điện trở danh định",
                value: variant.options!.resistance,
              },
              { label: "Công suất danh định", value: variant.options!.power },
              { label: "Dung sai", value: "±5%" },
            ],
          },
        ],
        packageContents: [
          `Điện trở ${variant.label}, số cái bằng số lượng mua`,
        ],
      },
    ]),
  ),
  relatedSlugs: [],
});
const sensor = base.find((product) => product.slug === "dht11")!;
const sensorDiagram = {
  src: "/products/diagrams/dht11.svg",
  alt: "Kết nối theo tên tín hiệu: VCC tới 3.3V, GND tới GND, DATA tới GPIO4. Xác nhận thứ tự chân trên module thực tế.",
  caption: "DHT11 · Sơ đồ theo tên tín hiệu, không phải thứ tự chân",
  diagram: true,
};
configure("dht11", {
  images: [...sensor.images, sensorDiagram],
  diagrams: [sensorDiagram],
  description: [
    "Cảm biến DHT11 đo nhiệt độ và độ ẩm cho các bài thực hành giám sát môi trường. Giao tiếp dữ liệu số một dây riêng của DHT, không phải giao thức Dallas 1-Wire.",
    "Sơ đồ minh họa dùng nguồn 3.3V để giữ tín hiệu DATA ở mức logic phù hợp với vi điều khiển 3.3V. Kiểm tra nhãn chân và điện trở kéo lên của module thực tế trước khi đấu dây.",
  ],
  keySpecifications: [
    { label: "Nhiệt độ (mẫu)", value: "0–50°C, ±2°C" },
    { label: "Độ ẩm (mẫu)", value: "20–80% RH, ±5% RH" },
    { label: "Giao tiếp", value: "DHT digital" },
    { label: "Nguồn module (mẫu)", value: "3.3–5V" },
  ],
  specificationGroups: [
    {
      title: "Đo lường · giá trị minh họa",
      rows: [
        { label: "Nhiệt độ", value: "0–50°C / ±2°C" },
        { label: "Độ ẩm", value: "20–80% RH / ±5% RH" },
        { label: "Chu kỳ đọc", value: "Không nhanh hơn 2 giây trong ví dụ" },
      ],
    },
    {
      title: "Điện và giao tiếp",
      rows: [
        {
          label: "Nguồn module",
          value: "3.3–5V (xác nhận theo module thực tế)",
        },
        { label: "Tín hiệu", value: "VCC / DATA / GND; xác nhận vị trí chân" },
      ],
    },
  ],
  packageContents: ["1 module DHT11 trong fixture minh họa"],
  excludedItems: ["Vi điều khiển và dây kết nối"],
  warnings: [
    "Kiểm tra nhãn chân thực tế; thứ tự chân khác nhau giữa các module. Không đưa DATA 5V trực tiếp vào GPIO 3.3V.",
  ],
  compatibleSlugs: ["resistor-10k"],
  relatedSlugs: ["sht30", "bme280", "ds18b20"],
  documents: [
    {
      title: "Ghi chú đấu nối DHT11",
      description: "Ghi chú minh họa, cần đối chiếu datasheet module thực tế.",
      format: "TXT",
      source: "VOLT Store · dữ liệu mẫu",
      href: "/product-resources/dht11.txt",
      download: true,
    },
  ],
});
configure("soldering-station", {
  description: [
    "Trạm hàn điều chỉnh nhiệt độ phục vụ lắp ráp và sửa chữa mạch. Đây là cấu hình minh họa giao diện cho nhóm dụng cụ; các giá trị cần được xác nhận trên nhãn thiết bị thực tế.",
  ],
  keySpecifications: [
    { label: "Công suất (mẫu)", value: "60W" },
    { label: "Nguồn vào (mẫu)", value: "220V AC" },
    { label: "Nhiệt độ (mẫu)", value: "200–480°C" },
    { label: "Khối lượng (mẫu)", value: "1.2 kg" },
  ],
  specificationGroups: [
    {
      title: "Điện và điều khiển · minh họa",
      rows: [
        { label: "Công suất", value: "60W" },
        { label: "Nguồn", value: "220V AC" },
        { label: "Dải điều chỉnh", value: "200–480°C" },
      ],
    },
    {
      title: "Vật lý · minh họa",
      rows: [
        { label: "Kích thước trạm", value: "150 × 100 × 90 mm" },
        { label: "Khối lượng", value: "1.2 kg" },
      ],
    },
  ],
  packageContents: [
    "1 bộ điều khiển",
    "1 tay hàn",
    "1 giá đỡ và miếng vệ sinh đầu hàn",
  ],
  excludedItems: ["Thiếc hàn, nhựa thông và phụ kiện hút khói"],
  warnings: [
    "Đầu hàn rất nóng. Dùng giá đỡ, giữ khu vực thông thoáng và ngắt nguồn trước khi thay phụ kiện.",
  ],
  tutorials: [
    {
      title: "Chuẩn bị trạm hàn an toàn",
      description: "Hướng dẫn minh họa · cơ bản",
      steps: [
        "Kiểm tra nguồn vào trên nhãn thiết bị và đặt trạm trên bề mặt chịu nhiệt.",
        "Chọn đầu hàn và nhiệt độ theo vật liệu, thử trên mạch thực hành.",
        "Đặt tay hàn lên giá khi không sử dụng; tắt nguồn sau khi hoàn tất.",
      ],
    },
  ],
});
configure("tcs34725", {
  relatedSlugs: ["bh1750", "sht30"],
  warnings: [
    "Sản phẩm mẫu hiện hết hàng; thông tin kỹ thuật vẫn có thể tra cứu.",
  ],
});
export const productDetailFixtures = base;
export function getProductDetail(slug: string) {
  return base.find((product) => product.slug === slug);
}
export function detailCategory(product: ProductDetail) {
  return catalogCategories.find(
    (category) => category.id === product.categoryId,
  );
}
export function resolveReferences(slugs: string[] = []) {
  return slugs.flatMap((slug) => {
    const product = getProductDetail(slug);
    return product ? [product] : [];
  });
}
