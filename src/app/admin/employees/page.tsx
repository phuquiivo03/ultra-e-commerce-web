import { forbidden } from "next/navigation";
import { hasPermission, requireAdminPage } from "@/lib/auth/authorization";
import { readEmployeeContacts } from "@/lib/server/employee-contacts";
import { EmployeeForm } from "./employee-form";

export default async function AdminEmployeesPage() {
  await requireAdminPage();
  if (!(await hasPermission("employees.manage"))) forbidden();

  const employees = await readEmployeeContacts();

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Nhân viên</h1>
          <p>Quản lý thông tin liên hệ và trạng thái hiển thị ở chân trang cửa hàng.</p>
        </div>
      </div>
      <div className="admin-editor-content">
        <EmployeeForm />
        {employees.map((employee) => <EmployeeForm key={employee.id} employee={employee} />)}
      </div>
    </>
  );
}
