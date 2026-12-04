import type { Metadata } from "next";
import { AdminKabuk } from "@/components/admin/AdminKabuk";

export const metadata: Metadata = {
  title: "Yönetim",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminKabuk>{children}</AdminKabuk>;
}
