import "@/components/shopping/vietqr.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ShoppingChrome } from "@/components/shopping/shopping-chrome";
import { GrandOpeningWelcome } from "@/components/grand-opening/grand-opening-welcome";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShoppingChrome header={<SiteHeader />} footer={<SiteFooter />}>
      {children}
      <GrandOpeningWelcome />
    </ShoppingChrome>
  );
}
