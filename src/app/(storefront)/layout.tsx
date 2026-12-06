import "@/components/shopping/vietqr.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ShoppingChrome } from "@/components/shopping/shopping-chrome";

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return <ShoppingChrome header={<SiteHeader />} footer={<SiteFooter />}>{children}</ShoppingChrome>;
}
