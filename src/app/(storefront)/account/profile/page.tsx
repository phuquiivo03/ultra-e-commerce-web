import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer, customerDisplay } from "@/lib/auth/server";
import { ProfileForm } from "@/components/auth/profile-form";
import { CustomerIdentity } from "@/components/auth/customer-identity";
import { SignOut } from "@/components/auth/sign-out";

export const metadata: Metadata = { title: "Thông tin tài khoản | VOLT Store", robots: { index: false } };
export default async function Profile() {
  const customer = await requireCustomer("/account/profile");
  return <main id="main-content" className="container account-page">
    <section className="auth-card auth-card--profile">
      <h1>Thông tin tài khoản</h1>
      <p>Quản lý thông tin liên hệ và địa chỉ nhận hàng mặc định.</p>
      <CustomerIdentity customer={customerDisplay(customer)} />
      <p className="profile-orders-link"><Link className="text-link" href="/account/orders">Xem đơn hàng của tôi →</Link></p>
      <p className="profile-orders-link"><Link className="text-link" href="/account/sourcing">Yêu cầu tìm linh kiện của tôi →</Link></p>
      <ProfileForm initialValues={{
        full_name: customer.profile!.full_name!, phone: customer.profile!.phone!, address: customer.profile!.address!,
        province_code: customer.profile!.province_code?.toString() ?? "",
        ward_code: customer.profile!.ward_code?.toString() ?? "",
      }} />
      <div className="auth-switch"><SignOut /></div>
    </section>
  </main>;
}
