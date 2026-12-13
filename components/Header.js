"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, Heart, User, Eye, Globe, ExternalLink, LayoutDashboard, LogOut, Wrench } from "lucide-react";
import { FaYoutube, FaFacebookF, FaLinkedinIn } from "react-icons/fa6";
import { SERVICE_CATEGORIES } from "../data/services";
import { formatCount } from "../utils/formatCount";
import { useAuth } from "@/context/AuthContext";
import { RopePullingDevBadge } from "./RopePullingDevBadge";

const STORAGE_KEY = "phidim_service_categories";

export const Header = ({
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  visitorCount = 1285,
  onOpenAuth,
  onSearchSubmit
}) => {
  const { user, isAuthenticated, logout } = useAuth();
  const [categories, setCategories] = useState(SERVICE_CATEGORIES);

  const loadCategoriesFromStorage = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;

      // Only keep active categories, normalize to { id, name } shape
      const normalized = parsed
        .filter((cat) => cat?.is_active !== false && cat?.name)
        .map((cat) => ({
          id: cat.id,
          name: cat.name,
        }));

      if (normalized.length > 0) {
        setCategories(normalized);
      }
    } catch (err) {
      console.error("Failed to parse service categories from localStorage:", err);
    }
  };

  useEffect(() => {
    loadCategoriesFromStorage();

    // Keep in sync if another tab/component updates localStorage
    const handleStorageChange = (e) => {
      if (e.key === STORAGE_KEY) {
        loadCategoriesFromStorage();
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && onSearchSubmit) {
      onSearchSubmit();
    }
  };

  return (
    <header className="font-navbar bg-white border-b border-gray-200 py-2.5 sm:py-3 px-3 sm:px-4 md:px-6" data-navbar="true">
      <div className="max-w-[1700px] mx-auto grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:gap-6">

        {/* Brand Logo - Desktop & Tablet */}
        <button type="button" className="flex min-w-0 items-center gap-2 cursor-pointer select-none text-left" onClick={() => setSelectedCategory("ALL")} aria-label="Phidim Service home">
          <div className="relative w-9 h-9 md:w-10 md:h-10 rounded-full overflow-hidden border-2 border-green-500/80 shadow-xs hover:scale-105 transition-transform bg-slate-950 p-0.5 shrink-0">
            <img
              src="/logo.png"
              alt="Phidim Service Logo"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-black text-gray-900 tracking-tight leading-none flex items-center gap-1">
              <span>PHIDIM SERVICE</span>
            </h1>
            <p className="text-[9px] text-gray-500 font-semibold tracking-wider uppercase mt-0.5">
              Panchthar • Koshi • Nepal
            </p>
          </div>
        </button>

        {/* Search Bar Container */}
        <div className="w-full min-w-0 sm:col-span-2 sm:row-start-2 xl:col-span-1 xl:col-start-2 xl:row-start-1">
          <div className="flex items-center border-2 border-gray-300 rounded-lg overflow-hidden focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-600/20 transition-all bg-white shadow-xs">
            <input
              type="text"
              placeholder="Search technical services & repair specialists..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Search services"
              className="min-w-0 flex-1 px-3 py-2.5 text-sm text-gray-800 focus:outline-hidden font-medium"
            />
            <div className="hidden md:block shrink-0 border-l border-gray-200 bg-gray-50 px-2.5 py-1.5">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Service category"
                className="w-32 2xl:w-40 bg-transparent text-xs text-gray-700 font-bold focus:outline-hidden cursor-pointer py-0.5 uppercase"
              >
                <option value="ALL">ALL SERVICES</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={onSearchSubmit}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold transition-colors flex items-center justify-center cursor-pointer gap-1.5 shrink-0"
              title="Search"
            >
              <Search className="w-4 h-4" />
              <span className="hidden sm:inline text-xs uppercase tracking-wider font-extrabold">Search</span>
            </button>
          </div>
        </div>

        {/* Social Links, Visitor Counter & Portfolio */}
        <div className="hidden sm:flex items-center gap-2 justify-end sm:col-start-2 sm:row-start-1 xl:col-start-3">
          <div className="flex items-center gap-2 sm:gap-2.5">
            {!isAuthenticated && (
              <div className="hidden lg:flex items-center gap-2 sm:gap-2.5">
                <a
                  href="https://www.facebook.com/dhanraj.serma.14"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-7.5 h-7.5 rounded-full bg-[#1877f2] text-white flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-xs hover:shadow-md"
                  title="Facebook: Dhanraj Serma"
                >
                  <FaFacebookF className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://www.youtube.com/@semikserma"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-full bg-[#ff0000] hover:bg-[#e60000] text-white flex items-center justify-center hover:scale-115 active:scale-95 transition-all shadow-sm hover:shadow-md hover:shadow-red-500/40 ring-1 ring-red-400/30"
                  title="YouTube: @semikserma"
                >
                  <FaYoutube className="w-4.5 h-4.5" />
                </a>
                <a
                  href="https://www.linkedin.com/in/semik-serma-8263a3391/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-7.5 h-7.5 rounded-full bg-[#0a66c2] text-white flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-xs hover:shadow-md"
                  title="LinkedIn: Semik Serma"
                >
                  <FaLinkedinIn className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {/* View Counter Badge */}
            <div className="hidden sm:flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-900 px-2 py-0.5 rounded-full text-[11px] font-black shadow-2xs" title="Total Visitor Count">
              <Eye className="w-3 h-3 text-blue-600 animate-pulse shrink-0" />
              <span>{formatCount(visitorCount)} Views</span>
            </div>

            {/* Developer Portfolio with Animated Rope-Pulling Character */}
            <RopePullingDevBadge />
          </div>
        </div>

      </div>
    </header>
  );
};
