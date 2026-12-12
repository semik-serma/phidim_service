import { proxyBackend } from "../../../../lib/backendProxy.js";
import { getBackendBase } from "../../../../lib/backendConfig.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function handle(request, context) {
  return proxyBackend(request, context, getBackendBase(), "/api/backend");
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD, handle as OPTIONS };
