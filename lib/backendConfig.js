function normalizeBase(value) {
  return value?.trim().replace(/\/+$/, "") || "";
}

export const DJANGO_PUBLIC_URL = normalizeBase(process.env.NEXT_PUBLIC_DJANGO_API_URL);
export const DJANGO_WEBSOCKET_URL = normalizeBase(process.env.NEXT_PUBLIC_DJANGO_WS_URL) || DJANGO_PUBLIC_URL;
export const BOOKING_REALTIME_ENABLED = process.env.NEXT_PUBLIC_BOOKING_REALTIME_ENABLED === "true";
export const BOOKING_REALTIME_NOTICE = "We're still building the backend for this feature. It will be available soon.";

export function getDjangoBase() {
  return normalizeBase(process.env.DJANGO_API_URL) || DJANGO_PUBLIC_URL;
}

export function getDjangoFallback() {
  return normalizeBase(process.env.DJANGO_LOCAL_API_URL);
}

export function getBackendBase() {
  return normalizeBase(process.env.BACKEND_API_URL)
    || normalizeBase(process.env.NEXT_PUBLIC_BACKEND_URL)
    || getDjangoBase();
}

export function getSocketBackendBase() {
  return normalizeBase(process.env.SOCKET_BACKEND_URL)
    || normalizeBase(process.env.NEXT_PUBLIC_SOCKET_URL)
    || getBackendBase();
}
