import { DJANGO_WEBSOCKET_URL } from "./backendConfig.js";

export function getCallHost() {
  return process.env.NEXT_PUBLIC_VIDEO_CALL_URL?.trim()
    || DJANGO_WEBSOCKET_URL;
}

export function buildCallSocketUrl(host, path, token, pageProtocol) {
  if (!host) throw new Error("Configure a Django WebSocket address.");
  const url = new URL(path, host);
  if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol)) throw new Error("Invalid call server address.");
  url.protocol = ["https:", "wss:"].includes(url.protocol) ? "wss:" : "ws:";
  if (pageProtocol === "https:" && url.protocol !== "wss:") throw new Error("Video calls require an HTTPS or WSS call server.");
  url.search = "";
  url.hash = "";
  if (token) url.searchParams.set("token", token);
  return url.toString();
}

export function getCallToken() {
  for (const key of ["phidim_access_token", "phidim_jwt_token"]) {
    const cookie = document.cookie.split(";").map(part => part.trim()).find(part => part.startsWith(`${key}=`));
    if (cookie) return decodeURIComponent(cookie.slice(key.length + 1));
  }
  return localStorage.getItem("phidim_access_token") || localStorage.getItem("token") || "";
}
