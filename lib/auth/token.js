import { normalizeRole } from "./roles.js";
import { fetchDjangoApi } from "../djangoApi.js";

export const ACCESS_COOKIE = "phidim_access_token";

// Safe for both middleware (Edge) and server components. Decoding alone
// never authenticates a session: Django must accept the exact token first.
export async function verifyAccessToken(token) {
  if (typeof token !== "string" || !token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    let role = normalizeRole(payload.role);
    const hasRole = Object.prototype.hasOwnProperty.call(payload, "role");
    if (
      payload.token_type !== "access" || (hasRole && !role) ||
      typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now() ||
      !["string", "number"].includes(typeof payload.user_id) ||
      String(payload.user_id).trim() === ""
    ) return null;

    const response = await fetchDjangoApi("/token/verify/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      cache: "no-store",
      redirect: "error",
    }, { timeout: 5000, replaySafe: true });
    if (response.status !== 200 || payload.exp * 1000 <= Date.now()) return null;
    // Standard Simple JWT tokens may omit custom role claims. Resolve the role
    // with this verified token, never with a browser-supplied profile.
    let profile = {};
    if (!hasRole) {
      const userPath = process.env.DJANGO_AUTH_USER_URL || "/api/auth/user/";
      const profileOptions = {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store", redirect: "error",
      };
      // Resolve the profile on the backend that accepted the token.
      const userResponse = response.url
        ? await fetch(new URL(userPath, response.url).href, { ...profileOptions, signal: AbortSignal.timeout(5000) })
        : await fetchDjangoApi(userPath, profileOptions, { timeout: 5000 });
      if (userResponse.status !== 200) return null;
      profile = await userResponse.json();
      const userId = profile.pk ?? profile.id;
      role = normalizeRole(profile.role);
      if (!role || userId == null || String(userId) !== String(payload.user_id) || payload.exp * 1000 <= Date.now()) return null;
    }
    return { ...profile, ...payload, role };
  } catch {
    return null;
  }
}
