import type { Metadata } from "next";
import { requireCustomer, customerDisplay } from "@/lib/auth/server";
import { ProfileForm } from "@/components/auth/profile-form";
import { CustomerIdentity } from "@/components/auth/customer-identity";
import { SignOut } from "@/components/auth/sign-out";

export const metadata: Metadata = { title: "Thông tin tài khoản | MạchMở", robots: { index: false } };
export default async function Profile() {
  const customer = await requireCustomer("/account/profile");
  return <main id="main-content" className="container account-page">
    <section className="auth-card auth-card--profile">
      <h1>Thông tin tài khoản</h1>
      <p>Quản lý thông tin liên hệ và địa chỉ nhận hàng mặc định.</p>
      <CustomerIdentity customer={customerDisplay(customer)} />
      <ProfileForm initialValues={{ full_name: customer.profile!.full_name!, phone: customer.profile!.phone!, address: customer.profile!.address! }} />
      <div className="auth-switch"><SignOut /></div>
    </section>
  </main>;
}
