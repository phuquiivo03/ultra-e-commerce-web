"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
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

function normalizeLocationName(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function LocationSelect({
  id, name, label, searchLabel, value, onChange, options, disabled, loading, message, description,
}: {
  id: string;
  name: string;
  label: string;
  searchLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: { code: number; value: string; name: string }[];
  disabled: boolean;
  loading: boolean;
  message?: string;
  description?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = normalizeLocationName(search).trim().replace(/\s+/g, " ");
  const matches = query
    ? options.filter((option) => normalizeLocationName(option.name).includes(query))
    : options;
  const selected = options.find((option) => option.value === value);
  const active = matches[activeIndex];
  const listId = `${id}-options`;
  const activeId = active ? `${listId}-${active.code}` : undefined;
  const errorId = `${id}-error`;

  useEffect(() => {
    if (open) searchInput.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function openOptions() {
    const bounds = trigger.current?.getBoundingClientRect();
    if (bounds) {
      const spaceBelow = window.innerHeight - bounds.bottom;
      setAbove(spaceBelow < 240 && bounds.top > spaceBelow);
    }
    setSearch("");
    setActiveIndex(-1);
    setOpen(true);
  }

  function closeOptions() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function selectOption(option: (typeof options)[number]) {
    closeOptions();
    if (option.value !== value) onChange(option.value);
  }

  return (
    <div className="checkout-field">
      <label id={`${id}-label`} htmlFor={id}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <div
        className="location-select"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <button
          ref={trigger}
          type="button"
          id={id}
          name={name}
          className="location-select__trigger"
          disabled={disabled}
          aria-busy={loading}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          data-invalid={Boolean(message)}
          aria-describedby={[ `${id}-required`, message ? errorId : description ].filter(Boolean).join(" ")}
          onClick={() => open ? setOpen(false) : openOptions()}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              openOptions();
            }
          }}
        >
          <span id={`${id}-value`}>{selected?.name ?? `Chọn ${label.toLowerCase()}`}</span>
          <Icon name="chevron-down" size={16} />
        </button>
        <span id={`${id}-required`} className="visually-hidden">Bắt buộc</span>
        {open ? (
          <div className="location-select__popup" data-above={above}>
            <input
              ref={searchInput}
              type="search"
              role="combobox"
              aria-label={searchLabel}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={listId}
              aria-activedescendant={activeId}
              placeholder={`${searchLabel}…`}
              autoComplete="off"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape" || (event.key === "Tab" && event.shiftKey)) {
                  event.preventDefault();
                  closeOptions();
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const option = active ?? matches[0];
                  if (option) selectOption(option);
                } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.length) {
                  event.preventDefault();
                  setActiveIndex(event.key === "ArrowDown"
                    ? (activeIndex + 1) % matches.length
                    : activeIndex < 0 ? matches.length - 1 : (activeIndex + matches.length - 1) % matches.length);
                }
              }}
            />
            <div className="location-select__options">
              <div id={listId} role="listbox" aria-labelledby={`${id}-label`}>
                {matches.map((option, index) => (
                  <button
                    type="button"
                    role="option"
                    tabIndex={-1}
                    id={`${listId}-${option.code}`}
                    key={option.code}
                    aria-selected={option.value === value}
                    data-active={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(option)}
                  >
                    {option.name}
                    {option.value === value ? <Icon name="check" size={16} /> : null}
                  </button>
                ))}
              </div>
              <div role="status">
                {matches.length ? null : <small>Không tìm thấy kết quả.</small>}
              </div>
            </div>
          </div>
        ) : null}
      </div>
      {message ? <p className="field-error" id={errorId}>{message}</p> : null}
    </div>
  );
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
  const provinceMessage = !provinceLoading && !provinces.length
    ? "Không thể tải danh sách tỉnh / thành phố. Hãy tải lại trang."
    : provinceError;
  const wardMessage = province && !wardsLoading && !wards.length
    ? "Không thể tải danh sách phường / xã. Hãy chọn lại tỉnh / thành phố."
    : wardError;

  return <>
    <LocationSelect
      id={`${idPrefix}-${provinceName}`}
      name={provinceName}
      label="Tỉnh / Thành phố"
      searchLabel="Tìm tên tỉnh hoặc thành phố"
      value={provinceValue}
      onChange={onProvinceChange}
      options={provinces.map((item) => ({
        code: item.code,
        value: useCodes ? String(item.code) : provinceCityId(item),
        name: item.name,
      }))}
      disabled={disabled || !provinces.length}
      loading={provinceLoading}
      message={provinceMessage}
      description={provinceDescription}
    />
    <LocationSelect
      key={province?.code}
      id={`${idPrefix}-${wardName}`}
      name={wardName}
      label="Phường / Xã"
      searchLabel="Tìm tên phường hoặc xã"
      value={wardValue}
      onChange={onWardChange}
      options={wards.map((ward) => ({
        code: ward.code,
        value: useCodes ? String(ward.code) : ward.name,
        name: ward.name,
      }))}
      disabled={disabled || !wards.length}
      loading={wardsLoading}
      message={wardMessage}
    />
  </>;
}
