import { proxyBackend } from "../../../../lib/backendProxy.js";
import { fetchDjangoApi } from "../../../../lib/djangoApi.js";
import { getDjangoBase } from "../../../../lib/backendConfig.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function handle(request, context) {
  return proxyBackend(request, context, getDjangoBase(), "/api/django", (url, options) => {
    const { pathname, search } = new URL(url);
    return fetchDjangoApi(pathname + search, options);
  });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD, handle as OPTIONS };
