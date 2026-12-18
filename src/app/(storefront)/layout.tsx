import "@/components/shopping/vietqr.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ShoppingChrome } from "@/components/shopping/shopping-chrome";
import { GrandOpeningWelcome } from "@/components/grand-opening/grand-opening-welcome";
import { shopZaloUrl } from "@/lib/server/support-contact";
import { ChatWidget } from "@/components/chat/chat-widget";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShoppingChrome
      header={<SiteHeader />}
      footer={<SiteFooter />}
      zaloUrl={shopZaloUrl()}
    >
      {children}
      <GrandOpeningWelcome />
      {process.env.CHAT_ENABLED === "true" ? <ChatWidget /> : null}
    </ShoppingChrome>
  );
}
