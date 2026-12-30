import "server-only";
import { unstable_cache } from "next/cache";
import { StorageApiError } from "@supabase/supabase-js";
import { fixtureMode } from "@/lib/supabase/env";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

export type Employee = {
  name: string;
  phone: string;
  status: "online" | "offline";
};

export const employeeContactsTag = "employee-contacts";
export const defaultEmployeeContacts: Array<Employee & { id: string }> = [];

export function employeeContactStorage() {
  return createPrivilegedSupabase().storage.from(employeeContactsTag);
}

export async function readEmployeeContacts() {
  const storage = employeeContactStorage();
  const pageSize = 100;
  const employees: typeof defaultEmployeeContacts = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await storage.list("", {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    const contacts = await Promise.all(data.map(async ({ name, updated_at }) => {
      if (!name.endsWith(".json")) return null;
      // Storage's CDN can still serve the previous version after a successful edit.
      const file = await storage.download(name, { cacheNonce: updated_at ?? undefined }, { cache: "no-store" });
      // An admin can delete a contact between listing and downloading it.
      if (file.error instanceof StorageApiError && file.error.statusCode === "404") return null;
      if (file.error) throw file.error;
      const contact = JSON.parse(await file.data.text()) as Employee;
      return { ...contact, id: name.slice(0, -5) };
    }));
    employees.push(...contacts.filter((contact) => contact !== null));
    if (data.length < pageSize) break;
  }

  return employees.sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export async function getFooterEmployeeContacts() {
  if (fixtureMode()) return defaultEmployeeContacts;

  try {
    return await unstable_cache(
      readEmployeeContacts,
      [employeeContactsTag, process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""],
      { tags: [employeeContactsTag], revalidate: 300 },
    )();
  } catch (error) {
    console.error("Không thể tải danh sách liên hệ nhân viên.", error);
    return defaultEmployeeContacts;
  }
}
