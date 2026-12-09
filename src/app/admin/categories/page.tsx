import type { Metadata } from "next";
import { ReferenceManager } from "@/components/admin/reference-manager";
export const metadata: Metadata = { title: "Danh mục | Quản trị MạchMở", robots: { index: false, follow: false } };
export default function CategoriesPage() { return <ReferenceManager kind="category" />; }
