"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { omsDate, type OrderDetail } from "@/lib/admin/orders/model";
import type { Shipment } from "@/lib/admin/orders/operations";
import { orderPost } from "./shared";
import { OperationDialog } from "./operation-dialog";

export function shipmentPayload(data: FormData) {
  return {
    kind: String(data.get("kind")),
    carrier: String(data.get("carrier")),
    tracking: String(data.get("tracking") ?? ""),
    url: String(data.get("url") ?? ""),
    eta: data.get("eta") ? `${data.get("eta")}T12:00:00+07:00` : "",
    note: String(data.get("shippingNote") ?? ""),
  };
}
export function ShipmentFields({ shipment }: { shipment?: Shipment | null }) {
  const [kind, setKind] = useState(shipment?.delivery_kind ?? "carrier");
  return (
    <>
      <label className="admin-field">
        Hình thức bàn giao
        <select
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
        >
          <option value="carrier">Hãng vận chuyển</option>
          <option value="local">Giao hàng nội bộ</option>
          <option value="pickup">Khách nhận tại cửa hàng</option>
        </select>
      </label>
      <label className="admin-field">
        {kind === "carrier" ? "Đơn vị vận chuyển" : "Đơn vị hoặc điểm bàn giao"}
        <input
          name="carrier"
          required
          maxLength={100}
          defaultValue={shipment?.carrier_name ?? ""}
          list="order-carriers"
        />
      </label>
      <datalist id="order-carriers">
        <option value="Giao Hàng Nhanh" />
        <option value="Giao Hàng Tiết Kiệm" />
        <option value="Viettel Post" />
        <option value="VNPost" />
        <option value="J&T Express" />
      </datalist>
      <label className="admin-field">
        Mã vận đơn {kind !== "carrier" ? "(không bắt buộc)" : ""}
        <input
          name="tracking"
          required={kind === "carrier"}
          maxLength={160}
          defaultValue={shipment?.tracking_number ?? ""}
        />
      </label>
      <label className="admin-field">
        Liên kết theo dõi HTTPS (không bắt buộc)
        <input
          name="url"
          type="url"
          maxLength={1000}
          defaultValue={shipment?.tracking_url ?? ""}
        />
        <small>
          Hỗ trợ GHN, GHTK, Viettel Post, VNPost, J&T, Ninja Van, BEST và SPX.
          Có thể bỏ trống.
        </small>
      </label>
      <label className="admin-field">
        Ngày giao dự kiến
        <input
          name="eta"
          type="date"
          defaultValue={
            shipment?.estimated_delivery_at
              ? new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date(shipment.estimated_delivery_at))
              : ""
          }
        />
      </label>
      <label className="admin-field">
        Ghi chú vận chuyển nội bộ
        <textarea
          name="shippingNote"
          maxLength={2000}
          rows={3}
          defaultValue={shipment?.internal_note ?? ""}
        />
      </label>
    </>
  );
}
export function ShipmentInformation({
  order,
  shipment,
  canManage,
}: {
  order: OrderDetail;
  shipment: Shipment | null;
  canManage: boolean;
}) {
  const router = useRouter(),
    lock = useRef(false);
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!shipment) return null;
  return (
    <section className="admin-card oms-panel">
      <h2>Vận đơn</h2>
      <dl className="oms-definition">
        <div>
          <dt>Đơn vị vận chuyển</dt>
          <dd>{shipment.carrier_name}</dd>
        </div>
        <div>
          <dt>Mã vận đơn</dt>
          <dd>{shipment.tracking_number ?? "Không áp dụng"}</dd>
        </div>
        {shipment.tracking_url ? (
          <div>
            <dt>Theo dõi</dt>
            <dd>
              <a
                href={shipment.tracking_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mở trang vận chuyển ↗
              </a>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Bàn giao thủ công</dt>
          <dd>{omsDate.format(new Date(shipment.handed_over_at))}</dd>
        </div>
        <div>
          <dt>Nhân viên phụ trách</dt>
          <dd>{shipment.responsible_name}</dd>
        </div>
        {shipment.estimated_delivery_at ? (
          <div>
            <dt>Dự kiến giao</dt>
            <dd>{omsDate.format(new Date(shipment.estimated_delivery_at))}</dd>
          </div>
        ) : null}
        {shipment.internal_note ? (
          <div>
            <dt>Ghi chú nội bộ</dt>
            <dd>{shipment.internal_note}</dd>
          </div>
        ) : null}
      </dl>
      {canManage && order.status === "shipping" ? (
        <button
          type="button"
          className="admin-button admin-button--quiet"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
        >
          Sửa thông tin vận đơn
        </button>
      ) : null}
      {open ? (
        <OperationDialog
          title="Sửa thông tin vận đơn"
          busy={busy}
          error={error}
          onClose={() => setOpen(false)}
          onSubmit={async (data) => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              await orderPost({
                id: order.id,
                version: order.version,
                action: "shipment",
                payload: shipmentPayload(data),
              });
              setOpen(false);
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể lưu vận đơn.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>
            {order.lookup_code} · Thay đổi sẽ được ghi vào lịch sử. Email không
            tự động gửi lại; có thể chủ động gửi lại thông báo đang giao trong
            lịch sử email.
          </p>
          <ShipmentFields shipment={shipment} />
        </OperationDialog>
      ) : null}
    </section>
  );
}
