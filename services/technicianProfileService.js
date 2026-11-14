import { djangoFetch } from "../lib/djangoClient.js";
import { readToken } from "./bookingService.js";

const API_BASE = (process.env.NEXT_PUBLIC_DJANGO_API_URL || "http://localhost:8000").replace(/\/+$/, "");
export const VERIFICATION_FIELDS = ["nagarita_front", "nagarita_back", "certificate"];

async function checkResponse(response, fallback) {
  if (response.ok) return;
  if (response.status === 401) throw new Error("Your session expired. Please sign in again.");
  const data = await response.json().catch(() => null);
  const message = data && typeof data === "object" ? Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : String(value)}`).join("; ") : "";
  throw new Error(message || fallback);
}

export async function fetchTechnicianProfile({ token = readToken(), baseUrl = API_BASE, fetchImpl = djangoFetch, signal } = {}) {
  if (!token) throw new Error("Please sign in again to view your profile.");
  const response = await fetchImpl(baseUrl.replace(/\/+$/, "") + "/userprofile/", {
    method: "GET", headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error", signal,
  });
  await checkResponse(response, "Unable to load your profile. Please retry.");
  const data = await response.json();
  // Keep account and technician fields separate: both have an id, address,
  // and phone number, and flattening would overwrite the account values.
  const profile = data && { ...data.user, ...data, is_verified: data.is_verified ?? data.profile?.is_verified };
  if (!profile || typeof profile.is_verified !== "boolean") throw new Error("Invalid profile response. Please retry.");
  return profile;
}

export async function submitTechnicianVerification(files, { token = readToken(), baseUrl = API_BASE, fetchImpl = djangoFetch, signal } = {}) {
  if (!token) throw new Error("Please sign in again to verify your account.");
  const body = new FormData();
  for (const field of VERIFICATION_FIELDS) {
    const file = files?.[field];
    if (!(file instanceof Blob) || !file.size || !file.type.startsWith("image/")) throw new Error("Select an image for citizenship front, citizenship back, and certificate.");
    body.append(field, file);
  }
  const response = await fetchImpl(baseUrl.replace(/\/+$/, "") + "/profile/update/", {
    method: "PATCH", headers: { Authorization: `Bearer ${token}` }, body, cache: "no-store", redirect: "error", signal,
  });
  await checkResponse(response, "Unable to submit verification documents. Please retry.");
}
