import type { Metadata } from "next";
import { CheckoutPageClient } from "@/components/shopping/checkout-page";
import { getCustomer } from "@/lib/auth/server";
import { checkoutDeliveryLocation } from "@/lib/server/delivery-location";
export const metadata: Metadata = {
  title: "Thanh toán | VOLT Store",
  robots: { index: false },
};
export default async function CheckoutPage() {
  const customer = await getCustomer();
  return <CheckoutPageClient signedIn={Boolean(customer)} defaults={customer?.complete ? {
    name: customer.profile!.full_name!, phone: customer.profile!.phone!,
    address: customer.profile!.address!, email: customer.user.email ?? "",
    ...await checkoutDeliveryLocation(customer.profile!.province_code, customer.profile!.ward_code),
  } : undefined} />;
}
