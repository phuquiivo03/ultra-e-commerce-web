"use client";

import { useActionState } from "react";
import type { Employee } from "@/lib/server/employee-contacts";
import { saveEmployee } from "./actions";

export function EmployeeForm({ employee }: { employee?: Employee & { id: string } }) {
  const [state, action, pending] = useActionState(saveEmployee.bind(null, employee?.id ?? null), { message: "" });

  return (
    <form action={action} className="admin-editor-section admin-editor-content">
      <h2>{employee?.name ?? "Thêm nhân viên"}</h2>
      <div className="admin-form-grid admin-form-grid--three">
        <label className="admin-field">
          Tên nhân viên
          <input name="name" defaultValue={employee?.name} maxLength={100} required />
        </label>
        <label className="admin-field">
          Số điện thoại
          <input name="phone" type="tel" defaultValue={employee?.phone} maxLength={40} required />
        </label>
        <label className="admin-field">
          Trạng thái
          <select name="status" defaultValue={employee?.status ?? "offline"}>
            <option value="offline">Offline</option>
            <option value="online">Online</option>
          </select>
        </label>
      </div>
      <div className="admin-heading-actions">
        <button className="admin-button" type="submit" disabled={pending}>
          {employee ? "Lưu thay đổi" : "Thêm nhân viên"}
        </button>
        {employee && (
          <button
            className="admin-button admin-button--quiet"
            type="submit"
            name="intent"
            value="delete"
            formNoValidate
            disabled={pending}
            onClick={(event) => {
              if (!window.confirm(`Xoá nhân viên ${employee.name}?`)) event.preventDefault();
            }}
          >
            Xoá
          </button>
        )}
        {state.message && <span role={state.error ? "alert" : "status"}>{state.message}</span>}
      </div>
    </form>
  );
}
