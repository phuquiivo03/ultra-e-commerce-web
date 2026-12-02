import type { Metadata } from "next";
import { getAdminReferences } from "@/lib/admin/queries";
import { ReferenceManager } from "@/components/admin/reference-manager";
export const metadata: Metadata = { title: "Thông số kỹ thuật | Quản trị MạchMở", robots: { index: false, follow: false } };
export default async function SpecDefinitionsPage() { return <ReferenceManager kind="spec" references={await getAdminReferences()} />; }
