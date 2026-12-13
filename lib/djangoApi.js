import { DJANGO_PUBLIC_URL, getDjangoBase, getDjangoFallback } from "./backendConfig.js";

const UNAVAILABLE_STATUSES = new Set([502, 503, 504]);

export { DJANGO_PUBLIC_URL };

export function isLocalDjangoUrl(url) {
  const fallback = typeof window === "undefined"
    ? getDjangoFallback()
    : process.env.NEXT_PUBLIC_DJANGO_LOCAL_API_URL?.trim();
  return !!fallback && url.origin === new URL(fallback).origin;
}

function requestDjango(url, options, timeout) {
  const deadline = AbortSignal.timeout(timeout);
  return fetch(url, {
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, deadline]) : deadline,
  });
}

export async function fetchDjangoApi(
  path,
  options = {},
  { timeout = 30000, replaySafe = false } = {}
) {
  const primary = getDjangoBase();
  const fallback = getDjangoFallback();
  if (!primary) throw new Error("Configure DJANGO_API_URL or NEXT_PUBLIC_DJANGO_API_URL.");
  const target = new URL(path, primary + "/");
  if (!fallback || target.origin !== new URL(primary).origin || primary === fallback) {
    return requestDjango(target.href, options, timeout);
  }

  const method = (options.method || "GET").toUpperCase();
  const canReplay = replaySafe || ["GET", "HEAD", "OPTIONS"].includes(method);
  const availabilityTimeout = Math.min(timeout, 5000);
  const firstOptions = canReplay ? options : {
    method: "HEAD", redirect: "manual", cache: "no-store", signal: options.signal,
  };

  let upstream;
  try {
    upstream = await requestDjango(target.href, firstOptions, availabilityTimeout);
  } catch (error) {
    if (options.signal?.aborted) throw error;
  }
  if (upstream && !UNAVAILABLE_STATUSES.has(upstream.status)) {
    // Check availability before dispatching requests that can change state.
    return canReplay ? upstream : requestDjango(target.href, options, timeout);
  }
  await upstream?.body?.cancel().catch(() => {});
  options.signal?.throwIfAborted();
  return requestDjango(fallback + target.pathname + target.search, options, timeout);
}
