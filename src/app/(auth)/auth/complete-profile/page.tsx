import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCustomer, customerDisplay } from "@/lib/auth/server";
import { safeReturnPath } from "@/lib/auth/navigation";
import { ProfileForm } from "@/components/auth/profile-form";
import { CustomerIdentity } from "@/components/auth/customer-identity";
import { SignOut } from "@/components/auth/sign-out";

export const metadata: Metadata = { title: "Hoàn thiện hồ sơ | VOLT Store", robots: { index: false } };
export default async function CompleteProfile({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnPath(params.next);
  // Preserve the intended destination, not the auth route, across an expired session.
  const customer = await requireCustomer(next, false);
  if (customer.complete) redirect(next);
  const display = customerDisplay(customer);
  return <section className="auth-card auth-card--profile">
    <span className="auth-eyebrow">CHỈ CÒN MỘT BƯỚC</span>
    <h1>Hoàn thiện hồ sơ</h1>
    <p>Vui lòng bổ sung thông tin để VOLT Store có thể hỗ trợ bạn mua sắm và giao hàng thuận tiện hơn.</p>
    <CustomerIdentity customer={display} />
    <ProfileForm onboarding next={next} initialValues={{
      full_name: customer.profile?.full_name?.trim() || (display.name === "Khách hàng" ? "" : display.name),
      phone: customer.profile?.phone ?? "", address: customer.profile?.address ?? "",
      province_code: customer.profile?.province_code?.toString() ?? "",
      ward_code: customer.profile?.ward_code?.toString() ?? "",
    }} />
    <div className="auth-switch"><SignOut label="Đăng xuất hoặc đổi tài khoản Google" /></div>
  </section>;
}
