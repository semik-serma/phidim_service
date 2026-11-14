import { djangoFetch } from "../lib/djangoClient.js";
import { readToken } from "./bookingService.js";

const API_BASE = (process.env.NEXT_PUBLIC_DJANGO_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function errorMessage(response, fallback) {
  if (response.status === 401) return "Your session expired. Please sign in again.";
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return fallback;
  return Object.entries(data)
    .map(([key, value]) => `${key === "detail" ? "" : `${key}: `}${Array.isArray(value) ? value.join(" ") : String(value)}`)
    .join("; ") || fallback;
}

function isProfile(value) {
  return value && Number.isInteger(value.id) && typeof value.email === "string"
    && typeof value.first_name === "string" && typeof value.last_name === "string";
}

export async function fetchCurrentProfile({
  token = readToken(), baseUrl = API_BASE, fetchImpl = djangoFetch, signal,
} = {}) {
  if (!token) throw new Error("Please sign in again to view your profile.");
  const response = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/userprofile/`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error(await errorMessage(response, "Unable to load your profile. Please retry."));
  const profile = await response.json();
  if (!isProfile(profile)) throw new Error("Invalid profile response. Please retry.");
  return profile;
}

export async function updateCurrentProfile(fields, {
  token = readToken(), baseUrl = API_BASE, fetchImpl = djangoFetch, signal,
} = {}) {
  if (!token) throw new Error("Please sign in again to update your profile.");
  const payload = Object.fromEntries(["first_name", "last_name", "address", "phone_number"]
    .map(key => [key, typeof fields?.[key] === "string" ? fields[key].trim() : ""]));
  if (!payload.first_name || !payload.last_name) throw new Error("First name and last name are required.");

  const response = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/update/profile/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error(await errorMessage(response, "Unable to update your profile. Please retry."));
  const profile = await response.json();
  if (!isProfile(profile)) throw new Error("Invalid profile update response. Please refresh and try again.");
  return profile;
}
