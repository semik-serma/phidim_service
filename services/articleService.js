import { djangoFetch, djangoBrowserUrl, resolveDjangoPage } from "../lib/djangoClient.js";
import { DJANGO_PUBLIC_URL as DJANGO_API_BASE_URL } from "../lib/djangoApi.js";

function readAccessToken() {
  if (typeof document === "undefined") return "";
  const cookie = document.cookie.split(";").map(part => part.trim()).find(part => part.startsWith("phidim_access_token="));
  return cookie ? decodeURIComponent(cookie.slice("phidim_access_token=".length)) : "";
}

export async function createDjangoArticle({ title, content, image, token = readAccessToken(), signal, fetchImpl = djangoFetch, baseUrl = DJANGO_API_BASE_URL }) {
  if (!title?.trim()) throw new Error("Please enter a title.");
  if (!content?.trim()) throw new Error("Please enter article content.");
  if (!(image instanceof Blob) || !image.size || !image.type.startsWith("image/")) throw new Error("Please select an image file.");
  if (!token) throw new Error("Please sign in again to create an article.");

  const body = new FormData();
  body.append("title", title.trim());
  body.append("content", content.trim());
  body.append("image", image);
  const response = await fetchImpl(baseUrl.replace(/\/+$/, "") + "/articles/", {
    method: "POST",
    headers: { Accept: "application/json", Authorization: "Bearer " + token },
    body,
    signal: signal || AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = data && Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : String(value)}`).join("; ");
    throw new Error(response.status === 401 ? "Your session expired. Please sign in again." : response.status === 403 ? "You do not have permission to create articles." : detail || `Unable to create article (${response.status}). Please try again.`);
  }
}

export function selectNewestArticle(articles) {
  return articles.reduce((latest, article) => {
    if (!latest) return article;
    const timestamp = (item) => Date.parse(item.created_at) || 0;
    return timestamp(article) > timestamp(latest) ||
      (timestamp(article) === timestamp(latest) && Number(article.id) > Number(latest.id))
      ? article : latest;
  }, null);
}

export function resolveArticleImage(image, baseUrl = DJANGO_API_BASE_URL) {
  if (!image) return null;
  try {
    const url = new URL(image, baseUrl + "/");
    return ["http:", "https:"].includes(url.protocol) ? djangoBrowserUrl(url.href) : null;
  } catch { return null; }
}

export async function fetchNewestDjangoArticle({ signal, fetchImpl = djangoFetch, baseUrl = DJANGO_API_BASE_URL } = {}) {
  const articles = [];
  let url = new URL("articles/", baseUrl.replace(/\/$/, "") + "/").href;
  const visited = new Set();
  while (url) {
    if (visited.has(url)) throw new Error("Repeated articles pagination URL");
    visited.add(url);
    const response = await fetchImpl(url, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Unable to load articles (" + response.status + ")");
    const data = await response.json();
    const page = Array.isArray(data) ? data : data?.results;
    if (!Array.isArray(page)) throw new Error("Invalid articles response");
    articles.push(...page);
    const next = !Array.isArray(data) && data.next ? resolveDjangoPage(data.next, url, baseUrl) : null;
    if (next && next.origin !== new URL(baseUrl).origin) throw new Error("Unexpected articles pagination origin");
    url = next?.href || null;
  }
  const article = selectNewestArticle(articles);
  return article ? { ...article, image: resolveArticleImage(article.image, baseUrl) } : null;
}
