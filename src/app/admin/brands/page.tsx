import type { Metadata } from "next";
import { ReferenceManager } from "@/components/admin/reference-manager";
export const metadata: Metadata = { title: "Thương hiệu | Quản trị VOLT Store", robots: { index: false, follow: false } };
export default function BrandsPage() { return <ReferenceManager kind="brand" />; }
