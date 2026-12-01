import type { ReactNode } from "react";
import { StorefrontInteractions } from "@/components/storefront-interactions";
import "./catalog.css";

export default function ProductsLayout({ children }: { children: ReactNode }) {
  // An isolated frontend demo store; the root storefront cart is untouched.
  return <StorefrontInteractions demo>{children}</StorefrontInteractions>;
}
