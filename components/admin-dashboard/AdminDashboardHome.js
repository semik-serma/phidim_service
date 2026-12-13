"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Home, Images, LayoutDashboard, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import CreateArticleForm from "./CreateArticleForm";
import { HomepageCarouselManager } from "./HomepageCarouselManager";

export default function AdminDashboardHome({ initialTab = "dashboard" }) {
  const { logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState("");

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setError("");
    try {
      await logout();
    } catch {
      setError("Unable to log out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-dvh bg-slate-50 text-slate-900">
      <aside aria-label="Admin sidebar" className="sticky top-0 flex h-dvh w-20 shrink-0 flex-col border-r border-emerald-900/30 bg-[#061510] px-3 py-5 text-slate-300 dark:bg-[#040d0a] md:w-64 md:px-5">
          <Link href="/admin/dashboard" aria-label="Phidim Service admin dashboard" className="flex items-center justify-center gap-3 pb-6 md:justify-start">
            <img src="/logo.png" alt="" className="h-11 w-11 shrink-0 rounded-full border-2 border-emerald-500 bg-slate-950 object-contain p-0.5" />
            <div className="hidden md:block">
              <p className="text-xs font-bold uppercase tracking-wider text-white">Phidim <span className="text-emerald-400">Service</span></p>
              <p className="mt-1 text-xs text-emerald-400/70">Administration</p>
            </div>
          </Link>
            <nav aria-label="Admin dashboard tabs" className="flex flex-col gap-2 border-t border-emerald-900/30 pt-5">
              {[
                { id: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
                { id: "article", label: "Article", href: "/admin/article", icon: FileText },
                { id: "hero-carousel", label: "Hero Carousel", href: "/admin/hero-carousel", icon: Images },
              ].map(({ icon: Icon, ...tab }) => (
                <Link key={tab.id} href={tab.href} title={tab.label} aria-current={initialTab === tab.id ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-lg border px-3 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#061510] md:justify-start ${initialTab === tab.id ? "border-emerald-500/40 bg-gradient-to-r from-emerald-500/25 via-emerald-500/15 to-transparent text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.12)]" : "border-transparent text-slate-300 hover:bg-white/5 hover:text-white"}`}>
                  <Icon size={19} aria-hidden="true" />
                  <span className="sr-only md:not-sr-only">{tab.label}</span>
                </Link>
              ))}
            </nav>
          <nav aria-label="Admin dashboard actions" className="mt-auto flex flex-col gap-2 border-t border-emerald-900/30 pt-5">
            <Link
              href="/"
              title="Back to Home"
              className="inline-flex min-h-11 items-center justify-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#061510] md:justify-start"
            >
              <Home size={18} aria-hidden="true" />
              <span className="sr-only md:not-sr-only">Back to Home</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              aria-busy={isLoggingOut}
              title="Logout"
              className="inline-flex min-h-11 items-center justify-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-rose-400 transition-colors hover:bg-rose-950/30 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#061510] disabled:cursor-wait disabled:opacity-60 md:justify-start"
            >
              <LogOut size={18} aria-hidden="true" />
              <span className="sr-only md:not-sr-only">{isLoggingOut ? "Logging out…" : "Logout"}</span>
            </button>
          </nav>
      </aside>
      <main aria-labelledby="admin-dashboard-title" className="min-w-0 flex-1">
        <header className="border-b border-slate-200 bg-white px-4 py-6 sm:px-8">
          <p className="text-xs font-medium text-green-700">Admin workspace</p>
          <h1 id="admin-dashboard-title" className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{initialTab === "hero-carousel" ? "Hero Carousel" : initialTab === "article" ? "Article" : "Admin Dashboard"}</h1>
        </header>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        {initialTab === "article" && <CreateArticleForm />}
        {initialTab === "hero-carousel" && <HomepageCarouselManager />}
      </div>
      </main>
    </div>
  );
}
