import { djangoFetch, djangoBrowserUrl, resolveDjangoPage } from "../lib/djangoClient.js";
import { DJANGO_PUBLIC_URL as BASE_URL } from "../lib/djangoApi.js";

const IMAGE_FIELDS = ["first_image", "second_image", "third_image"];

function accessToken() {
  if (typeof document === "undefined") return "";
  const cookie = document.cookie.split(";").map(value => value.trim()).find(value => value.startsWith("phidim_access_token="));
  return cookie ? decodeURIComponent(cookie.slice("phidim_access_token=".length)) : "";
}

export function heroBannersToSlides(banners, baseUrl = BASE_URL) {
  return banners.flatMap(banner => IMAGE_FIELDS.flatMap(field => {
    if (!banner?.[field]) return [];
    try {
      const url = new URL(banner[field], baseUrl.replace(/\/+$/, "") + "/");
      if (!["http:", "https:"].includes(url.protocol)) return [];
      return [{
        id: `hero-banner-${banner.id}-${field}`,
        title: banner.title || "Featured services",
        description: banner.discription || "",
        subtitle: "PHIDIM SERVICE • FEATURED",
        buttonText: "Explore services",
        image: djangoBrowserUrl(url.href),
      }];
    } catch { return []; }
  }));
}

export async function fetchHeroBanners({ fetchImpl = djangoFetch, baseUrl = BASE_URL, signal } = {}) {
  let url = `${baseUrl.replace(/\/+$/, "")}/hero-banners/`;
  const banners = [];
  const visited = new Set();
  while (url) {
    if (visited.has(url)) throw new Error("Repeated hero banner pagination URL.");
    visited.add(url);
    const response = await fetchImpl(url, { cache: "no-store", headers: { Accept: "application/json" }, signal: signal || AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Unable to load hero banners (${response.status}).`);
    const data = await response.json();
    const page = Array.isArray(data) ? data : data?.results;
    if (!Array.isArray(page)) throw new Error("Invalid hero banner response.");
    banners.push(...page);
    const next = !Array.isArray(data) && data.next ? resolveDjangoPage(data.next, url, baseUrl) : null;
    if (next && next.origin !== new URL(baseUrl).origin) throw new Error("Unexpected hero banner pagination origin.");
    url = next?.href || null;
  }
  return banners;
}

export async function createHeroBanner({ title, description, images, token = accessToken(), fetchImpl = djangoFetch, baseUrl = BASE_URL, signal }) {
  if (!title?.trim()) throw new Error("Please enter a title.");
  if (!description?.trim()) throw new Error("Please enter a description.");
  if (!Array.isArray(images) || images.length < 1 || images.length > 3) throw new Error("Please select one to three images.");
  if (images.some(file => !(file instanceof Blob) || !file.size || !file.type.startsWith("image/"))) throw new Error("Please select valid image files.");
  if (!token) throw new Error("Please sign in again to create a hero banner.");
  const body = new FormData();
  body.append("title", title.trim());
  body.append("discription", description.trim());
  images.forEach((file, index) => body.append(IMAGE_FIELDS[index], file));
  const response = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/hero-banners/`, {
    method: "POST",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    body,
    signal: signal || AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = data && Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : String(value)}`).join("; ");
    throw new Error(response.status === 401 ? "Your session expired. Please sign in again." : response.status === 403 ? "Only admins can create hero banners." : detail || `Unable to create hero banner (${response.status}).`);
  }
  return response.json();
}
