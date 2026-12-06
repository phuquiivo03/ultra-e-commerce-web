export type Province = {
  code: number;
  name: string;
  codename: string;
  division_type: string;
  phone_code: number;
};

export type Ward = {
  code: number;
  name: string;
  codename: string;
  division_type: string;
  province_code: number;
};

// Keep the existing shipping region identifiers compatible with the API codes.
const shippingCityIds: Readonly<Record<number, string>> = {
  1: "hanoi",
  48: "danang",
  79: "hcm",
};

export function provinceCityId(province: Province): string {
  return shippingCityIds[province.code] ?? String(province.code);
}

export function shippingRegion(
  province: Province | undefined,
  regions: readonly string[],
): string | undefined {
  if (!province) return undefined;
  return regions.find((region) =>
    [
      provinceCityId(province),
      String(province.code),
      String(province.code).padStart(2, "0"),
      province.codename,
      province.name,
    ].includes(region),
  );
}

async function readLocations<T>(path: string, label: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok)
    throw new Error(`Không thể tải danh sách ${label}. Hãy tải lại trang.`);
  return response.json();
}

let provincesRequest: Promise<Province[]> | undefined;
const wardRequests = new Map<number, Promise<Ward[]>>();

export function loadProvinces(): Promise<Province[]> {
  provincesRequest ??= readLocations<Province[]>(
    "/data/locations/provinces.json",
    "tỉnh / thành phố",
  ).catch((error) => {
    provincesRequest = undefined;
    throw error;
  });
  return provincesRequest;
}

export function loadWards(provinceCode: number): Promise<Ward[]> {
  let request = wardRequests.get(provinceCode);
  if (!request) {
    request = readLocations<Ward[]>(
      `/data/locations/wards/${provinceCode}.json`,
      "phường / xã",
    ).catch((error) => {
      wardRequests.delete(provinceCode);
      throw error;
    });
    wardRequests.set(provinceCode, request);
  }
  return request;
}
