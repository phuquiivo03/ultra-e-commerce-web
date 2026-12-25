"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "nextjs-toploader/app";
import Link from "next/link";
import { validateDeliveryProfile, type DeliveryProfileValues, type ProfileErrors, type ProfileValues, type ProfileSaveResponse } from "@/lib/auth/profile";
import { ShippingLocationFields, useShippingLocations } from "@/components/shipping-location-fields";

export function ProfileForm({ initialValues, onboarding = false, next = "/" }: {
  initialValues: DeliveryProfileValues; onboarding?: boolean; next?: string;
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [login, setLogin] = useState("");
  const lock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const fieldToFocus = useRef<string | undefined>(undefined);
  const router = useRouter();
  const locations = useShippingLocations(values.province_code);
  useEffect(() => {
    if (pending || !fieldToFocus.current) return;
    form.current?.querySelector<HTMLElement>(`[name="${fieldToFocus.current}"]`)?.focus();
    fieldToFocus.current = undefined;
  }, [errors, pending]);

  function change(name: keyof DeliveryProfileValues, value: string) {
    const resetWard = name === "province_code";
    setValues(current => ({ ...current, [name]: value, ...(resetWard ? { ward_code: "" } : {}) }));
    setErrors(current => {
      const next = { ...current };
      delete next[name];
      if (resetWard) delete next.ward_code;
      return next;
    });
    setMessage(""); setSuccess(false);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const result = validateDeliveryProfile(values);
    setMessage(""); setSuccess(false); setLogin("");
    if (!result.success) {
      fieldToFocus.current = Object.keys(result.errors)[0];
      setErrors(result.errors);
      return;
    }
    lock.current = true; setPending(true); setErrors({});
    try {
      const response = await fetch("/api/account/profile", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ ...result.data, onboarding, next }), cache: "no-store",
      });
      const data: ProfileSaveResponse = await response.json();
      if (!data.ok) {
        fieldToFocus.current = Object.keys(data.errors ?? {})[0];
        setMessage(data.message); setErrors(data.errors ?? {}); setLogin(data.login ?? "");
        return;
      }
      window.dispatchEvent(new Event("profile:updated"));
      setValues(result.data); setSuccess(true);
      setMessage(onboarding ? "Đã hoàn tất hồ sơ. Đang đưa bạn trở lại…" : "Đã lưu thông tin tài khoản.");
      if (onboarding) router.replace(data.next);
      router.refresh();
    } catch { setMessage("Không thể kết nối. Thông tin đã nhập vẫn được giữ; vui lòng thử lại."); }
    finally { lock.current = false; setPending(false); }
  }
  function props(name: keyof ProfileValues) {
    return {
      id: `profile-${name}`, name, value: values[name], required: true, disabled: pending,
      "aria-invalid": !!errors[name], "aria-describedby": `${name}-help${errors[name] ? ` ${name}-error` : ""}`,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(name, event.target.value),
    };
  }
  return <form ref={form} onSubmit={submit} noValidate className="profile-form" aria-busy={pending}>
    <div className="checkout-field">
      <label htmlFor="profile-full_name">Họ và tên <span aria-hidden="true">*</span></label>
      <input {...props("full_name")} type="text" autoComplete="name" maxLength={120} placeholder="Nguyễn Minh Anh" />
      <small id="full_name-help">Tên người nhận hàng, có thể dùng dấu tiếng Việt.</small>
      {errors.full_name ? <p id="full_name-error" className="field-error">{errors.full_name}</p> : null}
    </div>
    <div className="checkout-field">
      <label htmlFor="profile-phone">Số điện thoại <span aria-hidden="true">*</span></label>
      <input {...props("phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={40} placeholder="0912 345 678" />
      <small id="phone-help">Số liên hệ giao hàng. Số điện thoại này chưa được xác minh bằng OTP.</small>
      {errors.phone ? <p id="phone-error" className="field-error">{errors.phone}</p> : null}
    </div>
    <ShippingLocationFields
      idPrefix="profile"
      useCodes
      locations={locations}
      provinceValue={values.province_code}
      wardValue={values.ward_code}
      onProvinceChange={(value) => change("province_code", value)}
      onWardChange={(value) => change("ward_code", value)}
      provinceError={errors.province_code}
      wardError={errors.ward_code}
      disabled={pending}
    />
    <div className="checkout-field">
      <label htmlFor="profile-address">Địa chỉ cụ thể <span aria-hidden="true">*</span></label>
      <textarea {...props("address")} rows={3} autoComplete="street-address" maxLength={500} placeholder="Số nhà, tên đường, thôn/ấp (nếu có)" />
      <small id="address-help">Bạn có thể thay đổi địa chỉ này sau hoặc dùng địa chỉ khác cho từng đơn hàng.</small>
      {errors.address ? <p id="address-error" className="field-error">{errors.address}</p> : null}
    </div>
    {message ? <p className={success ? "auth-success" : "auth-notice"} role={success ? "status" : "alert"}>{message}</p> : null}
    {login ? <Link className="text-link" href={login}>Đăng nhập lại với Google</Link> : null}
    <button className="button button--primary profile-submit" type="submit" disabled={pending}>{pending ? "Đang lưu…" : onboarding ? "Hoàn tất" : "Lưu thay đổi"}</button>
  </form>;
}
