"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import {
  fileError,
  MAX_IMAGES,
  validateSourcing,
  type FieldErrors,
  type SourcingSource,
  type SourcingValues,
} from "@/lib/sourcing/model";
import { SourcingImageUploader, type UploadImage } from "./uploader";

async function post(body: unknown) {
  const response = await fetch("/api/sourcing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(result.error), { fields: result.errors });
  return result;
}
const keyName = "machmo.sourcing.submission.v1";
export function SourcingRequestForm({
  query,
  source,
  contact,
  limits,
}: {
  query: string;
  source: SourcingSource;
  contact: { name: string; phone: string; email: string };
  limits: { maxQuantity: number; maxTotalBytes: number };
}) {
  const { push, replace } = useRouter(),
    form = useRef<HTMLFormElement>(null),
    key = useRef(""),
    intent = useRef<string | null>(null),
    lock = useRef(false),
    dirty = useRef(false),
    files = useRef<UploadImage[]>([]);
  const [images, setImages] = useState<UploadImage[]>([]),
    [errors, setErrors] = useState<FieldErrors>({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [description, setDescription] = useState(""),
    [phase, setPhase] = useState("");
  const setFiles = (next: UploadImage[]) => {
    files.current = next;
    setImages(next);
  };
  const patchFile = (id: string, patch: Partial<UploadImage>) =>
    setFiles(files.current.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  useEffect(() => {
    let active = true;
    try {
      key.current = sessionStorage.getItem(keyName) || crypto.randomUUID();
      sessionStorage.setItem(keyName, key.current);
    } catch {
      key.current = crypto.randomUUID();
    }
    // Recovers a committed receipt after a refresh/lost finalization response.
    void post({ action: "resume", key: key.current })
      .then((data) => {
        if (!active) return;
        if (data.requestId) {
          replace(`/sourcing/success/${data.requestId}`);
          return;
        }
        if (data.expired) {
          key.current = crypto.randomUUID();
          try {
            sessionStorage.setItem(keyName, key.current);
          } catch {}
          return;
        }
        if (data.intent && !dirty.current && data.values) {
          intent.current = data.intent;
          for (const [name, value] of Object.entries(data.values)) {
            const field = form.current?.elements.namedItem(name);
            if (
              field instanceof HTMLInputElement ||
              field instanceof HTMLTextAreaElement
            )
              field.value = value == null ? "" : String(value);
          }
          setDescription(data.values.description || "");
          const restored: UploadImage[] = data.images.map(
            (image: { id: string; original_size: number }) => ({
              id: image.id,
              file: null,
              size: image.original_size,
              preview: `/api/sourcing/staged-images/${image.id}?intent=${data.intent}`,
              status: "ready",
              progress: 100,
            }),
          );
          files.current = restored;
          setImages(restored);
          setMessage(
            "Đã khôi phục phiên gửi và ảnh đã tải. Hãy kiểm tra thông tin trước khi gửi lại.",
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      files.current.forEach((f) => URL.revokeObjectURL(f.preview));
    };
  }, [replace]);
  function addFiles(incoming: File[]) {
    const next = [...files.current];
    const failures: string[] = [];
    for (const file of incoming) {
      const error = fileError(file);
      if (error) {
        failures.push(`${file.name.slice(0, 50)}: ${error}`);
        continue;
      }
      if (next.length >= MAX_IMAGES) {
        failures.push("Chỉ có thể chọn tối đa 5 ảnh.");
        break;
      }
      if (
        next.reduce((sum, f) => sum + f.size, file.size) > limits.maxTotalBytes
      ) {
        failures.push(
          `Tổng dung lượng ảnh vượt quá ${Math.floor(limits.maxTotalBytes / 1024 / 1024)} MB.`,
        );
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file,
        size: file.size,
        preview: URL.createObjectURL(file),
        status: "selected",
        progress: 0,
      });
    }
    setFiles(next);
    setErrors((e) => ({
      ...e,
      images: failures.join(" ") || undefined,
      identification: next.length ? undefined : e.identification,
    }));
  }
  async function removeImage(id: string) {
    const image = files.current.find((f) => f.id === id);
    if (!image || lock.current) return;
    if (image.status === "ready" && intent.current) {
      lock.current = true;
      setBusy(true);
      try {
        await post({
          action: "remove_image",
          intent: intent.current,
          image: id,
        });
      } catch (e) {
        setMessage((e as Error).message);
        return;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }
    URL.revokeObjectURL(image.preview);
    setFiles(files.current.filter((f) => f.id !== id));
  }
  async function upload(image: UploadImage) {
    if (image.status === "ready") return;
    const file = image.file;
    if (!file) throw new Error("Hãy chọn lại ảnh chưa tải xong.");
    patchFile(image.id, { status: "uploading", progress: 0, error: undefined });
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", "/api/sourcing/uploads");
        xhr.timeout = 90000;
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.setRequestHeader("X-Sourcing-Intent", intent.current!);
        xhr.setRequestHeader("X-Sourcing-Image", image.id);
        xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable)
            patchFile(image.id, {
              progress: Math.min(99, Math.round((e.loaded / e.total) * 100)),
            });
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText);
            if (xhr.status < 200 || xhr.status >= 300)
              reject(new Error(data.error || "Chưa tải được ảnh."));
            else resolve();
          } catch {
            reject(new Error("Chưa nhận được xác nhận tải ảnh. Hãy thử lại."));
          }
        };
        xhr.onerror = xhr.ontimeout = () =>
          reject(new Error("Kết nối bị gián đoạn. Hãy thử lại ảnh này."));
        xhr.send(file);
      });
      patchFile(image.id, { status: "ready", progress: 100 });
    } catch (e) {
      patchFile(image.id, { status: "error", error: (e as Error).message });
      throw e;
    }
  }
  async function retryImage(id: string) {
    if (!intent.current || lock.current) return;
    const image = files.current.find((f) => f.id === id);
    if (!image) return;
    lock.current = true;
    setBusy(true);
    try {
      await upload(image);
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const raw = Object.fromEntries(new FormData(event.currentTarget)),
      checked = validateSourcing(
        { ...raw, source, search_query: query },
        files.current.length,
        limits.maxQuantity,
      );
    if (!checked.ok) {
      setErrors(checked.errors);
      const first = Object.keys(checked.errors)[0];
      requestAnimationFrame(() =>
        (
          form.current?.querySelector(
            `[name="${first === "identification" ? "product_name" : first}"]`,
          ) as HTMLElement
        )?.focus(),
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    setErrors({});
    try {
      setPhase("Đang chuẩn bị yêu cầu…");
      const started = await post({
        action: "begin",
        key: key.current,
        values: checked.data,
        imageCount: files.current.length,
        website: raw.website,
      });
      intent.current = started.id;
      if (started.requestId) {
        push(`/sourcing/success/${started.requestId}`);
        return;
      }
      setPhase("Đang tải ảnh tham khảo…");
      let failed = false;
      for (const image of files.current) {
        try {
          await upload(image);
        } catch {
          failed = true;
        }
      }
      if (failed)
        throw new Error(
          "Một số ảnh chưa tải thành công. Hãy thử lại từng ảnh hoặc xóa ảnh đó rồi gửi lại yêu cầu.",
        );
      setPhase("Đang gửi yêu cầu…");
      const result = await post({
        action: "finalize",
        intent: started.id,
        hash: started.hash,
        images: files.current.map((f) => f.id),
      });
      push(`/sourcing/success/${result.requestId}`);
    } catch (e) {
      const error = e as Error & { fields?: FieldErrors };
      setMessage(error.message || "Chưa gửi được yêu cầu. Hãy thử lại.");
      if (error.fields) setErrors(error.fields);
    } finally {
      lock.current = false;
      setBusy(false);
      setPhase("");
    }
  }
  const field = (
    name: keyof SourcingValues,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div className="sourcing-field">
      <label htmlFor={`sourcing-${name}`}>
        {label}
        {props.required ? <span className="sourcing-required"> *</span> : null}
      </label>
      <input
        id={`sourcing-${name}`}
        name={name}
        {...props}
        aria-invalid={
          !!errors[name] || (name === "product_name" && !!errors.identification)
        }
        aria-describedby={
          errors[name]
            ? `sourcing-${name}-error`
            : name === "product_name" && errors.identification
              ? "sourcing-identification-error"
              : undefined
        }
      />
      {errors[name] ? (
        <p className="sourcing-error" id={`sourcing-${name}-error`}>
          {errors[name]}
        </p>
      ) : null}
    </div>
  );
  return (
    <form
      className="sourcing-form"
      ref={form}
      onSubmit={submit}
      onChangeCapture={() => {
        dirty.current = true;
      }}
      noValidate
    >
      <div className="sourcing-form__header">
        <div>
          <span className="sourcing-eyebrow">BẮT ĐẦU TỪ NHU CẦU CỦA BẠN</span>
          <h2>Gửi yêu cầu tìm linh kiện</h2>
        </div>
        <span className="sourcing-free">Miễn phí</span>
      </div>
      <p className="sourcing-form__required">
        Các trường có dấu * là bắt buộc.
      </p>
      <fieldset disabled={busy}>
        <legend className="visually-hidden">
          Thông tin yêu cầu tìm linh kiện
        </legend>
        <div className="visually-hidden" aria-hidden="true">
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <section
          className="sourcing-form-section"
          aria-labelledby="component-section"
        >
          <div className="sourcing-section-heading">
            <span>01</span>
            <div>
              <h3 id="component-section">Thông tin linh kiện</h3>
              <p>Cung cấp những thông tin bạn biết về linh kiện cần tìm.</p>
            </div>
          </div>
          {errors.identification ? (
            <p
              id="sourcing-identification-error"
              className="sourcing-error sourcing-identification-error"
              role="alert"
            >
              {errors.identification}
            </p>
          ) : null}
          {field(
            "product_name",
            "Tên linh kiện / Mã sản phẩm (không bắt buộc)",
            {
              defaultValue: query,
              placeholder: "VD: STM32H743VIT6, ESP32-S3...",
              maxLength: 160,
              autoComplete: "off",
            },
          )}
          <div className="sourcing-field">
            <label htmlFor="sourcing-description">
              Mô tả nhu cầu <span>(không bắt buộc)</span>
            </label>
            <textarea
              id="sourcing-description"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="Mô tả thông số kỹ thuật, loại linh kiện, mục đích sử dụng hoặc vấn đề bạn cần giải quyết..."
              aria-invalid={!!errors.description}
              aria-describedby="sourcing-description-help"
            />
            <div className="sourcing-counter" id="sourcing-description-help">
              <span>
                {errors.description ||
                  "Chưa biết tên linh kiện? Bạn có thể mô tả hoặc gửi ảnh."}
              </span>
              <span>{description.length}/2.000</span>
            </div>
          </div>
          <div className="sourcing-field">
            <span className="sourcing-label">
              Hình ảnh tham khảo <span>(không bắt buộc)</span>
            </span>
            <SourcingImageUploader
              images={images}
              onFiles={addFiles}
              onRemove={(id) => void removeImage(id)}
              onRetry={(id) => void retryImage(id)}
              disabled={busy}
              error={errors.images}
            />
          </div>
          {field("reference_url", "Link sản phẩm tham khảo (không bắt buộc)", {
            type: "url",
            placeholder: "https://...",
            maxLength: 2048,
          })}
        </section>
        <section
          className="sourcing-form-section"
          aria-labelledby="purchase-section"
        >
          <div className="sourcing-section-heading">
            <span>02</span>
            <div>
              <h3 id="purchase-section">Nhu cầu mua hàng</h3>
              <p>Giúp chúng mình tìm nguồn hàng phù hợp hơn.</p>
            </div>
          </div>
          <div className="sourcing-field-row">
            {field("quantity", "Số lượng dự kiến", {
              type: "number",
              inputMode: "numeric",
              min: 1,
              max: limits.maxQuantity,
              step: 1,
              defaultValue: 1,
              required: true,
            })}
            {field(
              "estimated_budget",
              "Ngân sách dự kiến (VNĐ, không bắt buộc)",
              {
                type: "number",
                inputMode: "numeric",
                min: 0,
                max: 999999999999,
                step: 1,
                placeholder: "Tổng ngân sách cho toàn bộ số lượng",
              },
            )}
          </div>
          <p className="sourcing-field-help sourcing-budget-help">
            Ngân sách là dự kiến cho toàn bộ số lượng, chưa phải giá thỏa thuận.
          </p>
          <div className="sourcing-field">
            <label htmlFor="sourcing-additional_requirements">
              Yêu cầu bổ sung <span>(không bắt buộc)</span>
            </label>
            <textarea
              id="sourcing-additional_requirements"
              name="additional_requirements"
              rows={3}
              maxLength={1000}
              placeholder="VD: Ưu tiên hàng chính hãng, cần tương thích với thiết bị, thời gian mong muốn..."
            />
          </div>
        </section>
        <section
          className="sourcing-form-section"
          aria-labelledby="contact-section"
        >
          <div className="sourcing-section-heading">
            <span>03</span>
            <div>
              <h3 id="contact-section">Thông tin liên hệ</h3>
              <p>VOLT Store sẽ liên hệ qua Zalo để trao đổi và tư vấn cho bạn.</p>
            </div>
          </div>
          {field("customer_name", "Họ và tên", {
            defaultValue: contact.name,
            autoComplete: "name",
            maxLength: 120,
            placeholder: "Nhập họ và tên của bạn",
            required: true,
          })}
          <div className="sourcing-field-row">
            {field("customer_phone", "Số điện thoại sử dụng Zalo", {
              defaultValue: contact.phone,
              type: "tel",
              inputMode: "tel",
              autoComplete: "tel",
              maxLength: 40,
              placeholder: "VD: 0912 345 678",
              required: true,
            })}
            {field("customer_email", "Email (không bắt buộc)", {
              defaultValue: contact.email,
              type: "email",
              autoComplete: "email",
              maxLength: 254,
              placeholder: "ban@email.com",
            })}
          </div>
        </section>
      </fieldset>
      <div className="sourcing-form__footer">
        <div className="sourcing-notice">
          <ShieldCheck size={20} />
          <p>
            Gửi yêu cầu hoàn toàn miễn phí. VOLT Store sẽ hỗ trợ tìm nguồn hàng và
            tư vấn trước khi bạn quyết định mua.
          </p>
        </div>
        {message ? (
          <div className="sourcing-form-error" role="alert">
            <p>{message}</p>
            {message.includes("hết hạn") ||
            message.includes("nội dung khác") ? (
              <button
                type="button"
                onClick={() => {
                  key.current = crypto.randomUUID();
                  try {
                    sessionStorage.setItem(keyName, key.current);
                  } catch {}
                  intent.current = null;
                  setFiles(
                    files.current
                      .filter((i) => i.file)
                      .map((i) => ({ ...i, status: "selected", progress: 0 })),
                  );
                  setMessage("Đã tạo phiên mới. Hãy gửi lại yêu cầu.");
                }}
              >
                Tạo phiên gửi mới
              </button>
            ) : null}
          </div>
        ) : null}
        <p className="sourcing-privacy">
          VOLT Store dùng thông tin bạn nhập, từ khóa tìm kiếm (nếu có) và ảnh
          tham khảo để tìm linh kiện và tư vấn qua Zalo. Hệ thống lưu bản nháp
          khi bạn gửi yêu cầu và ghi tên tệp khi ảnh được tải lên. Vui lòng tránh tải lên dữ liệu
          cá nhân nhạy cảm không cần thiết. Xem{" "}
          <Link href="/privacy" target="_blank" rel="noopener">Chính sách bảo mật</Link>.
        </p>
        <button
          className="button button--primary sourcing-submit"
          type="submit"
          disabled={busy}
        >
          {busy ? (
            <>
              <LoaderCircle className="sourcing-spin" size={17} />
              {phase}
            </>
          ) : (
            <>
              Gửi yêu cầu tìm linh kiện <ArrowRight size={17} />
            </>
          )}
        </button>
        <span role="status" className="visually-hidden">
          {busy ? phase : ""}
        </span>
      </div>
    </form>
  );
}
