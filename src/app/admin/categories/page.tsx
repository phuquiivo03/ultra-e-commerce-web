import type { Metadata } from "next";
import { getAdminReferences } from "@/lib/admin/queries";
import { ReferenceManager } from "@/components/admin/reference-manager";
export const metadata: Metadata = { title: "Danh mục | Quản trị MạchMở", robots: { index: false, follow: false } };
export default async function CategoriesPage() { return <ReferenceManager kind="category" references={await getAdminReferences()} />; }
