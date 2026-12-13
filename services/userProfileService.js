import { djangoFetch } from "../lib/djangoClient.js";
import { DJANGO_PUBLIC_URL as API_BASE } from "../lib/djangoApi.js";
import { readToken } from "./bookingService.js";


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

async function postVerification(path, payload, fallback, {
  token = readToken(), baseUrl = API_BASE, fetchImpl = djangoFetch,
} = {}) {
  if (!token) throw new Error("Please sign in again to verify your account.");

  const headers = { Authorization: `Bearer ${token}` };
  if (payload) headers["Content-Type"] = "application/json";

  const response = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/otp/${path}/`, {
    method: "POST",
    headers,
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error(await errorMessage(response, fallback));
}

export function sendVerificationCode(options) {
  return postVerification("resend", null, "Unable to send a verification code. Please try again.", options);
}

export function verifyAccount(code, options) {
  const otp = code.trim();
  if (!otp) return Promise.reject(new Error("Enter your verification code."));
  return postVerification("verify", { otp_value: otp }, "Unable to verify your account. Please check the code and try again.", options);
}
