import { requireAdmin } from "@/lib/auth/guards";
import AdminDashboardPage from "@/components/admin-dashboard/AdminDashboardPage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = { title: "Create Article" };

export default async function AdminArticlePage() {
  await requireAdmin();
  return <AdminDashboardPage initialTab="article" />;
}
