import { DJANGO_PUBLIC_URL, fetchDjangoApi, isLocalDjangoUrl } from "./djangoApi.js";
import { getDjangoBase } from "./backendConfig.js";

// Services retain backend URLs for pagination validation. Only the transport
// translates them to the current frontend origin in the browser.
export function djangoBrowserUrl(value) {
  if (!value || typeof window === "undefined") return value;
  if (!DJANGO_PUBLIC_URL) return value;
  const target = new URL(value, DJANGO_PUBLIC_URL + "/");
  if (target.origin === new URL(DJANGO_PUBLIC_URL).origin || isLocalDjangoUrl(target)) {
    return `/api/django${target.pathname}${target.search}`;
  }
  return value;
}

export function djangoFetch(url, options) {
  if (typeof window === "undefined") {
    const base = DJANGO_PUBLIC_URL || getDjangoBase();
    const target = new URL(url, base ? base + "/" : undefined);
    if ((base && target.origin === new URL(base).origin) || isLocalDjangoUrl(target)) {
      return fetchDjangoApi(target.pathname + target.search, options);
    }
  }
  return fetch(djangoBrowserUrl(url), options);
}

export function resolveDjangoPage(next, current, base) {
  const url = new URL(next, current);
  const expectedOrigin = new URL(base).origin;
  // DRF may build an absolute pagination link from the loopback fallback.
  const configuredBase = DJANGO_PUBLIC_URL || getDjangoBase();
  if (configuredBase && expectedOrigin === new URL(configuredBase).origin && isLocalDjangoUrl(url)) {
    return new URL(expectedOrigin + url.pathname + url.search);
  }
  return url;
}
