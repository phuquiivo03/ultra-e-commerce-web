"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdminAccess, requirePermission } from "@/lib/auth/authorization";
import { employeeContactsTag, employeeContactStorage, type Employee } from "@/lib/server/employee-contacts";
import { publicError, RequestError } from "@/lib/server/security";

export async function saveEmployee(
  id: string | null,
  _previous: { message: string; error?: boolean },
  formData: FormData,
) {
  try {
    await requireAdminAccess();
    await requirePermission("employees.manage");

    if (id !== null && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
      throw new RequestError("Nhân viên không hợp lệ.");
    }

    const storage = employeeContactStorage();
    const deleting = formData.get("intent") === "delete";
    if (deleting) {
      if (!id) throw new RequestError("Nhân viên không hợp lệ.");
      const { error } = await storage.remove([`${id}.json`]);
      if (error) throw error;
    } else {
      const rawName = formData.get("name");
      const name = typeof rawName === "string" ? rawName.trim() : "";
      const rawPhone = formData.get("phone");
      const phone = typeof rawPhone === "string" ? rawPhone.replace(/[\s().-]/g, "") : "";
      const status = formData.get("status");
      if (!name || name.length > 100) {
        throw new RequestError("Nhập tên nhân viên từ 1 đến 100 ký tự.");
      }
      if (!/^\+?[0-9]{8,15}$/.test(phone)) {
        throw new RequestError("Nhập số điện thoại hợp lệ.");
      }
      if (status !== "online" && status !== "offline") {
        throw new RequestError("Trạng thái nhân viên không hợp lệ.");
      }

      const contact: Employee = { name, phone, status };
      const json = new Blob([JSON.stringify(contact)], { type: "application/json" });
      const options = { cacheControl: "0" };
      const { error } = id
        ? await storage.update(`${id}.json`, json, options)
        : await storage.upload(`${crypto.randomUUID()}.json`, json, options);
      if (error) throw error;
    }

    updateTag(employeeContactsTag);
    revalidatePath("/admin/employees");
    return { message: deleting ? "Đã xoá nhân viên." : "Đã lưu nhân viên." };
  } catch (error) {
    const result = publicError(error);
    return { message: result.message, error: true };
  }
}
