import { proxyBackend } from "../../../../lib/backendProxy.js";
import { fetchDjangoApi } from "../../../../lib/djangoApi.js";
import { getDjangoBase } from "../../../../lib/backendConfig.js";
import { ACCESS_COOKIE } from "../../../../lib/auth/token.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function handle(request, context) {
  const { path } = await context.params;
  const endpoint = path?.join("/");
  const origin = request.headers.get("origin");
  const useSession = (request.method === "GET" && endpoint === "service-areas")
    || (request.method === "POST" && endpoint === "comments"
      && (!origin || origin === new URL(request.url).origin)
      && request.headers.get("content-type")?.split(";")[0].trim() === "application/json");
  return proxyBackend(request, context, getDjangoBase(), "/api/django", (url, options) => {
    const { pathname, search } = new URL(url);
    const token = useSession && request.cookies.get(ACCESS_COOKIE)?.value;
    if (token && !options.headers.has("authorization")) {
      options.headers.set("authorization", `Bearer ${token}`);
    }
    return fetchDjangoApi(pathname + search, options);
  });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD, handle as OPTIONS };
