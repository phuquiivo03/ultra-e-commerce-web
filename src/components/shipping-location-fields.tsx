"use client";

import { useEffect, useState } from "react";
import { loadProvinces, loadWards, provinceCityId, type Province, type Ward } from "@/lib/locations";

export function useShippingLocations(provinceValue: string) {
  const [provinceData, setProvinceData] = useState<Province[] | null>(null);
  const [wardData, setWardData] = useState<{ code: number; wards: Ward[] } | null>(null);
  const provinces = provinceData ?? [];
  const province = provinces.find((item) =>
    provinceCityId(item) === provinceValue || String(item.code) === provinceValue,
  );
  const code = province?.code;

  useEffect(() => {
    let active = true;
    loadProvinces().then(
      (data) => { if (active) setProvinceData(data); },
      () => { if (active) setProvinceData([]); },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (code === undefined) return;
    let active = true;
    loadWards(code).then(
      (wards) => { if (active) setWardData({ code, wards }); },
      () => { if (active) setWardData({ code, wards: [] }); },
    );
    return () => { active = false; };
  }, [code]);

  const provinceLoading = provinceData === null;
  const wardsLoading = code !== undefined && wardData?.code !== code;
  const wards = wardData && wardData.code === code ? wardData.wards : [];
  return { provinces, province, wards, provinceLoading, wardsLoading };
}

export function ShippingLocationFields({
  idPrefix, provinceValue, wardValue, onProvinceChange, onWardChange, locations,
  provinceError, wardError, provinceDescription, disabled = false, useCodes = false,
}: {
  idPrefix: string;
  provinceValue: string;
  wardValue: string;
  onProvinceChange: (value: string) => void;
  onWardChange: (value: string) => void;
  locations: ReturnType<typeof useShippingLocations>;
  provinceError?: string;
  wardError?: string;
  provinceDescription?: string;
  disabled?: boolean;
  useCodes?: boolean;
}) {
  const { provinces, province, wards, provinceLoading, wardsLoading } = locations;
  const provinceName = useCodes ? "province_code" : "city";
  const wardName = useCodes ? "ward_code" : "ward";
  const provinceId = `${idPrefix}-${provinceName}`;
  const wardId = `${idPrefix}-${wardName}`;
  const provinceErrorId = `${provinceId}-error`;
  const wardErrorId = `${wardId}-error`;
  const provinceMessage = !provinceLoading && !provinces.length
    ? "Không thể tải danh sách tỉnh / thành phố. Hãy tải lại trang."
    : provinceError;
  const wardMessage = province && !wardsLoading && !wards.length
    ? "Không thể tải danh sách phường / xã. Hãy chọn lại tỉnh / thành phố."
    : wardError;

  return <>
    <div className="checkout-field">
      <label htmlFor={provinceId}>Tỉnh / Thành phố <span aria-hidden="true">*</span></label>
      <select
        id={provinceId}
        name={provinceName}
        value={provinceValue}
        onChange={(event) => onProvinceChange(event.target.value)}
        disabled={disabled || !provinces.length}
        aria-busy={provinceLoading}
        required
        aria-invalid={Boolean(provinceMessage)}
        aria-describedby={provinceMessage ? provinceErrorId : provinceDescription}
      >
        <option value="">Chọn tỉnh / thành phố</option>
        {provinces.map((item) => (
          <option key={item.code} value={useCodes ? String(item.code) : provinceCityId(item)}>
            {item.name}
          </option>
        ))}
      </select>
      {provinceMessage ? <p className="field-error" id={provinceErrorId}>{provinceMessage}</p> : null}
    </div>
    <div className="checkout-field">
      <label htmlFor={wardId}>Phường / Xã <span aria-hidden="true">*</span></label>
      <select
        id={wardId}
        name={wardName}
        value={wardValue}
        onChange={(event) => onWardChange(event.target.value)}
        disabled={disabled || !wards.length}
        aria-busy={wardsLoading}
        required
        aria-invalid={Boolean(wardMessage)}
        aria-describedby={wardMessage ? wardErrorId : undefined}
      >
        <option value="">Chọn phường / xã</option>
        {wards.map((ward) => (
          <option key={ward.code} value={useCodes ? String(ward.code) : ward.name}>
            {ward.name}
          </option>
        ))}
      </select>
      {wardMessage ? <p className="field-error" id={wardErrorId}>{wardMessage}</p> : null}
    </div>
  </>;
}
