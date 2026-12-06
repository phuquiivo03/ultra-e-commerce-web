import { mkdir, writeFile } from "node:fs/promises";

// API v2 uses the two-level administrative divisions after July 2025.
const source = "https://provinces.open-api.vn/api/v2/?depth=2";
const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
if (!response.ok)
  throw new Error(`Location API returned HTTP ${response.status}`);
const data = await response.json();
if (!Array.isArray(data) || !data.length)
  throw new Error("Location API returned an empty province list");

const provinceCodes = new Set();
const wardCodes = new Set();
const provinces = [];
const wardFiles = [];
for (const { wards, ...province } of data) {
  if (
    !Number.isInteger(province.code) ||
    province.code <= 0 ||
    !province.name ||
    !province.codename ||
    provinceCodes.has(province.code) ||
    !Array.isArray(wards) ||
    !wards.length
  )
    throw new Error(`Invalid province: ${province.code}`);
  provinceCodes.add(province.code);
  const entries = wards.map((ward) => {
    if (
      !Number.isInteger(ward.code) ||
      ward.code <= 0 ||
      !ward.name ||
      wardCodes.has(ward.code) ||
      (ward.province_code !== undefined && ward.province_code !== province.code)
    )
      throw new Error(
        `Invalid ward in province ${province.code}: ${ward.code}`,
      );
    wardCodes.add(ward.code);
    return { ...ward, province_code: province.code };
  });
  provinces.push(province);
  wardFiles.push([province.code, entries]);
}

const directory = new URL("../public/data/locations/", import.meta.url);
await mkdir(new URL("wards/", directory), { recursive: true });
const json = (value) => JSON.stringify(value, null, 2) + "\n";
await Promise.all([
  writeFile(new URL("provinces.json", directory), json(provinces)),
  ...wardFiles.map(([code, wards]) =>
    writeFile(new URL(`wards/${code}.json`, directory), json(wards)),
  ),
]);
console.log(
  `Saved ${provinces.length} provinces and ${wardCodes.size} wards from ${source}`,
);
