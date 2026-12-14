import type { Metadata } from "next";
import { ReferenceManager } from "@/components/admin/reference-manager";
export const metadata: Metadata = { title: "Thông số kỹ thuật | Quản trị VOLT Store", robots: { index: false, follow: false } };
export default function SpecDefinitionsPage() { return <ReferenceManager kind="spec" />; }
