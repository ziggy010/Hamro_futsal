import type { Metadata } from "next";
import type { ReactNode } from "react";
import AdminSidebarNav from "@/components/admin/admin-sidebar-nav";

// Adding an admin page to the home screen installs its own app that opens on
// Bookings. The file sits outside /admin because browsers fetch manifests
// without cookies, and /admin redirects to the login page.
export const metadata: Metadata = {
  title: "Strike Yard Admin",
  manifest: "/admin-app.webmanifest",
  appleWebApp: { capable: true, title: "Yard Admin", statusBarStyle: "black" },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen pb-[calc(80px+env(safe-area-inset-bottom))] xl:grid xl:grid-cols-[280px_minmax(0,1fr)] xl:gap-8 xl:pb-0">
      <aside className="hidden xl:block xl:px-6 xl:py-8">
        <div className="sticky top-24">
          <AdminSidebarNav />
        </div>
      </aside>

      <div className="xl:min-w-0">
        {children}
      </div>
    </div>
  );
}
