"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { currency } from "@/lib/format";
import {
  normalizeVoucherCode,
  voucherExpiryFormat,
  type AdminVoucher,
  type VoucherAccount,
} from "@/lib/vouchers";

const listKey = ["admin", "vouchers"] as const;
const pageSize = 20;
const statusLabels = {
  active: "Đang bật",
  inactive: "Đã tắt",
  expired: "Hết hạn",
};

async function adminVoucherRequest<T>(
  action: string,
  input: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/admin/vouchers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...input }),
    cache: "no-store",
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error ?? "Chưa thể quản lý voucher.");
  return result.data;
}

function Pagination({
  offset,
  hasNext,
  onChange,
}: {
  offset: number;
  hasNext: boolean;
  onChange: (offset: number) => void;
}) {
  if (!offset && !hasNext) return null;
  return (
    <div className="admin-heading-actions">
      <button
        type="button"
        className="admin-button admin-button--quiet"
        disabled={!offset}
        onClick={() => onChange(offset - pageSize)}
      >
        Trang trước
      </button>
      <button
        type="button"
        className="admin-button admin-button--quiet"
        disabled={!hasNext}
        onClick={() => onChange(offset + pageSize)}
      >
        Trang sau
      </button>
    </div>
  );
}

function VoucherEditor({
  voucher,
  onSaved,
  onClose,
}: {
  voucher: AdminVoucher | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState(voucher?.discount_type ?? "percent");
  const expiryLocal = voucher
    ? new Date(Date.parse(voucher.expires_at) + 7 * 3600000)
        .toISOString()
        .slice(0, 16)
    : "";
  const save = useMutation({
    mutationFn: (data: object) =>
      adminVoucherRequest<AdminVoucher>("save", data),
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get("expiresAt"));
    save.mutate({
      id: voucher?.id,
      version: voucher?.version,
      code: normalizeVoucherCode(String(form.get("code") ?? "")),
      visibility: form.get("visibility"),
      discountType: kind,
      value: Number(form.get("value")),
      minOrder: Number(form.get("minOrder")),
      expiresAt:
        value === expiryLocal && voucher
          ? new Date(voucher.expires_at).toISOString()
          : `${value}:00+07:00`,
      active: form.has("active"),
    });
  }

  return (
    <section className="admin-editor-section">
      <h2>{voucher ? `Chỉnh sửa ${voucher.code}` : "Tạo voucher"}</h2>
      <form onSubmit={submit}>
        <fieldset className="admin-form-grid" disabled={save.isPending}>
          <div className="admin-field">
            <label htmlFor="admin-voucher-code">Mã voucher</label>
            <input
              id="admin-voucher-code"
              name="code"
              maxLength={30}
              defaultValue={voucher?.code}
              readOnly={Boolean(voucher)}
              required
            />
          </div>
          <div className="admin-field">
            <label htmlFor="admin-voucher-visibility">Phạm vi</label>
            <select
              id="admin-voucher-visibility"
              className="admin-select"
              name="visibility"
              defaultValue={voucher?.visibility ?? "public"}
              disabled={Boolean(voucher)}
            >
              <option value="public">Công khai</option>
              <option value="assigned">Cấp riêng</option>
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="admin-voucher-kind">Loại giảm</label>
            <select
              id="admin-voucher-kind"
              className="admin-select"
              value={kind}
              onChange={(event) =>
                setKind(event.target.value === "fixed" ? "fixed" : "percent")
              }
            >
              <option value="percent">Phần trăm</option>
              <option value="fixed">Số tiền cố định</option>
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="admin-voucher-value">
              Mức giảm {kind === "percent" ? "(%)" : "(₫)"}
            </label>
            <input
              id="admin-voucher-value"
              name="value"
              type="number"
              min={1}
              max={kind === "percent" ? 100 : 999999999999}
              step={1}
              defaultValue={voucher?.value}
              required
            />
          </div>
          <div className="admin-field">
            <label htmlFor="admin-voucher-min">Tiền hàng tối thiểu (₫)</label>
            <input
              id="admin-voucher-min"
              name="minOrder"
              type="number"
              min={0}
              max={999999999999}
              step={1}
              defaultValue={voucher?.min_order ?? 0}
              required
            />
          </div>
          <div className="admin-field">
            <label htmlFor="admin-voucher-expiry">Hết hạn (giờ Việt Nam)</label>
            <input
              id="admin-voucher-expiry"
              name="expiresAt"
              type="datetime-local"
              defaultValue={expiryLocal}
              required
            />
          </div>
          <label>
            <input
              name="active"
              type="checkbox"
              defaultChecked={voucher?.is_active ?? true}
            />{" "}
            Bật voucher
          </label>
        </fieldset>
        {save.error ? <p role="alert">{save.error.message}</p> : null}
        <div className="admin-heading-actions">
          <button
            type="submit"
            className="admin-button"
            disabled={save.isPending}
          >
            {save.isPending ? "Đang lưu…" : "Lưu voucher"}
          </button>
          <button
            type="button"
            className="admin-button admin-button--quiet"
            disabled={save.isPending}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </form>
    </section>
  );
}

function VoucherAssignments({
  voucher,
  onClose,
}: {
  voucher: AdminVoucher;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<VoucherAccount | null>(null);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const assignmentKey = [...listKey, "assignments", voucher.id];
  const assignments = useQuery({
    queryKey: [...assignmentKey, offset],
    queryFn: ({ signal }) =>
      adminVoucherRequest<VoucherAccount[]>(
        "assignments",
        { id: voucher.id, offset },
        signal,
      ),
  });
  const lookup = useMutation({
    mutationFn: (search: string) =>
      adminVoucherRequest<VoucherAccount>("lookup", { email: search }),
    onSuccess: setTarget,
  });
  const change = useMutation({
    mutationFn: ({
      action,
      userId,
    }: {
      action: "grant" | "revoke";
      userId: string;
    }) => adminVoucherRequest(action, { id: voucher.id, userId }),
    onSuccess: async (_data, variables) => {
      setNotice(
        variables.action === "grant"
          ? "Đã cấp voucher."
          : "Đã thu hồi voucher.",
      );
      if (variables.action === "grant") {
        setTarget(null);
        setEmail("");
      } else if (offset && assignments.data?.length === 1) {
        setOffset(offset - pageSize);
      }
      await queryClient.invalidateQueries({ queryKey: assignmentKey });
    },
  });

  return (
    <section className="admin-editor-section">
      <div className="admin-page-heading">
        <h2>Cấp voucher {voucher.code}</h2>
        <button
          type="button"
          className="admin-button admin-button--quiet"
          onClick={onClose}
        >
          Đóng
        </button>
      </div>
      <form
        className="admin-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setTarget(null);
          setNotice("");
          change.reset();
          lookup.mutate(email.trim());
        }}
      >
        <label className="admin-search">
          <span className="visually-hidden">Email tài khoản</span>
          <input
            type="email"
            required
            maxLength={254}
            value={email}
            placeholder="Nhập email tài khoản"
            disabled={lookup.isPending || change.isPending}
            onChange={(event) => {
              setEmail(event.target.value);
              setTarget(null);
              lookup.reset();
            }}
          />
        </label>
        <button
          className="admin-button admin-button--quiet"
          disabled={lookup.isPending || change.isPending}
        >
          Tìm tài khoản
        </button>
      </form>
      {target ? (
        <p>
          {target.name ? `${target.name} · ` : ""}
          {target.email}{" "}
          <button
            type="button"
            className="admin-button"
            disabled={change.isPending}
            onClick={() =>
              change.mutate({ action: "grant", userId: target.userId })
            }
          >
            Cấp voucher
          </button>
        </p>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {lookup.error || change.error ? (
        <p role="alert">{(lookup.error || change.error)?.message}</p>
      ) : null}
      <h3>Tài khoản đã được cấp</h3>
      {assignments.isPending ? (
        <p role="status">Đang tải tài khoản…</p>
      ) : assignments.isError ? (
        <p role="alert">
          {assignments.error.message}{" "}
          <button
            type="button"
            className="admin-button admin-button--quiet"
            onClick={() => void assignments.refetch()}
          >
            Thử lại
          </button>
        </p>
      ) : assignments.data.length ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Tên</th>
                  <th>Lượt dùng</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {assignments.data.slice(0, pageSize).map((account) => (
                  <tr key={account.userId}>
                    <td>{account.email}</td>
                    <td>{account.name ?? "—"}</td>
                    <td>{account.used ? "Đã dùng" : "Chưa dùng"}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-button admin-button--quiet"
                        disabled={change.isPending}
                        aria-label={`Thu hồi voucher của ${account.email}`}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Thu hồi voucher của ${account.email}?`,
                            )
                          ) {
                            setNotice("");
                            change.mutate({
                              action: "revoke",
                              userId: account.userId,
                            });
                          }
                        }}
                      >
                        Thu hồi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            offset={offset}
            hasNext={assignments.data.length > pageSize}
            onChange={setOffset}
          />
        </>
      ) : (
        <p>Chưa cấp voucher cho tài khoản nào.</p>
      )}
    </section>
  );
}

export function VoucherManager() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState({
    search: "",
    visibility: "",
    status: "",
    offset: 0,
  });
  const [editor, setEditor] = useState<AdminVoucher | "new" | null>(null);
  const [assigning, setAssigning] = useState<AdminVoucher | null>(null);
  const [notice, setNotice] = useState("");
  const vouchers = useQuery({
    queryKey: [...listKey, filter],
    queryFn: ({ signal }) =>
      adminVoucherRequest<AdminVoucher[]>("list", filter, signal),
  });

  return (
    <div>
      <div className="admin-page-heading">
        <h1>Voucher</h1>
        <button
          className="admin-button"
          type="button"
          onClick={() => {
            setEditor("new");
            setAssigning(null);
            setNotice("");
          }}
        >
          Tạo voucher
        </button>
      </div>
      {notice ? <p role="status">{notice}</p> : null}
      {editor ? (
        <VoucherEditor
          key={editor === "new" ? "new" : editor.id}
          voucher={editor === "new" ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setNotice("Đã lưu voucher.");
            void queryClient.invalidateQueries({ queryKey: listKey });
          }}
        />
      ) : null}
      {assigning ? (
        <VoucherAssignments
          key={assigning.id}
          voucher={assigning}
          onClose={() => setAssigning(null)}
        />
      ) : null}
      <form
        className="admin-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilter({
            search: String(form.get("search")).trim(),
            visibility: String(form.get("visibility")),
            status: String(form.get("status")),
            offset: 0,
          });
        }}
      >
        <label className="admin-search">
          <span className="visually-hidden">Tìm theo mã</span>
          <input name="search" placeholder="Tìm theo mã" maxLength={30} />
        </label>
        <select
          name="visibility"
          className="admin-select"
          aria-label="Phạm vi voucher"
        >
          <option value="">Mọi phạm vi</option>
          <option value="public">Công khai</option>
          <option value="assigned">Cấp riêng</option>
        </select>
        <select
          name="status"
          className="admin-select"
          aria-label="Trạng thái voucher"
        >
          <option value="">Mọi trạng thái</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
        <button className="admin-button admin-button--quiet">Lọc</button>
      </form>
      {vouchers.isPending ? (
        <p role="status">Đang tải voucher…</p>
      ) : vouchers.isError ? (
        <p role="alert">
          {vouchers.error.message}{" "}
          <button
            className="admin-button admin-button--quiet"
            type="button"
            onClick={() => void vouchers.refetch()}
          >
            Thử lại
          </button>
        </p>
      ) : vouchers.data.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Phạm vi</th>
                <th>Mức giảm</th>
                <th>Hết hạn</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.data.slice(0, pageSize).map((voucher) => (
                <tr key={voucher.id}>
                  <td>
                    <strong>{voucher.code}</strong>
                  </td>
                  <td>
                    {voucher.visibility === "public"
                      ? "Công khai"
                      : "Cấp riêng"}
                  </td>
                  <td>
                    {voucher.discount_type === "percent"
                      ? `${voucher.value}%`
                      : currency.format(voucher.value)}
                  </td>
                  <td>
                    <time dateTime={voucher.expires_at}>
                      {voucherExpiryFormat.format(new Date(voucher.expires_at))}
                    </time>
                  </td>
                  <td>{statusLabels[voucher.status]}</td>
                  <td>
                    <div className="admin-heading-actions">
                      <button
                        type="button"
                        className="admin-button admin-button--quiet"
                        onClick={() => {
                          setEditor(voucher);
                          setAssigning(null);
                          setNotice("");
                        }}
                      >
                        Sửa
                      </button>
                      {voucher.visibility === "assigned" ? (
                        <button
                          type="button"
                          className="admin-button admin-button--quiet"
                          onClick={() => {
                            setAssigning(voucher);
                            setEditor(null);
                            setNotice("");
                          }}
                        >
                          Cấp mã
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Không có voucher phù hợp.</p>
      )}
      <Pagination
        offset={filter.offset}
        hasNext={(vouchers.data?.length ?? 0) > pageSize}
        onChange={(offset) => setFilter((current) => ({ ...current, offset }))}
      />
    </div>
  );
}
