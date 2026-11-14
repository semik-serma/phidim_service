"use client";

import AdminDashboardNewUI from "./AdminDashboardNewUI";
import AdminDashboardHome from "./AdminDashboardHome";
import RoleGuard from "@/components/RoleGuard";

export default function AdminDashboardPage({ initialTab = "dashboard" }) {
  return (
    <RoleGuard roles={["ADMIN"]}>
      {["dashboard", "article", "hero-carousel"].includes(initialTab) ? (
        <AdminDashboardHome initialTab={initialTab} />
      ) : (
        <AdminDashboardNewUI initialTab={initialTab} />
      )}
    </RoleGuard>
  );
}
