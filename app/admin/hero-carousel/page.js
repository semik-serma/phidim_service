import { requireAdmin } from "@/lib/auth/guards";
import AdminDashboardPage from "@/components/admin-dashboard/AdminDashboardPage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = { title: "Create Hero Carousel" };

export default async function AdminHeroCarouselPage() {
  await requireAdmin();
  return <AdminDashboardPage initialTab="hero-carousel" />;
}
