import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import provinces from "../../../public/data/locations/provinces.json";
import { provinceCityId, type Ward } from "@/lib/locations";

export async function resolveDeliveryLocation(provinceCode: number | null, wardCode: number | null) {
  const province = provinces.find((item) => item.code === provinceCode);
  if (!province || wardCode === null) return { province, ward: undefined };
  const file = path.join(process.cwd(), "public/data/locations/wards", `${province.code}.json`);
  const wards: Ward[] = JSON.parse(await readFile(file, "utf8"));
  return { province, ward: wards.find((item) => item.code === wardCode && item.province_code === province.code) };
}

export async function checkoutDeliveryLocation(provinceCode: number | null, wardCode: number | null) {
  const { province, ward } = await resolveDeliveryLocation(provinceCode, wardCode);
  return { city: province ? provinceCityId(province) : "", ward: ward?.name ?? "" };
}
