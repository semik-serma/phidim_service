import { getBackendBase, getSocketBackendBase } from "./lib/backendConfig.js";

const nextConfig = {
  reactStrictMode: true,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const backend = getBackendBase();
    const socketBackend = getSocketBackendBase();
    return {
      afterFiles: socketBackend ? [{
        source: "/api/realtime/:path*",
        destination: `${socketBackend}/socket.io/:path*`,
      }] : [],
      // Catch-all API route handlers must run before the legacy upstream rewrite.
      fallback: backend ? [{
        source: "/api/:path*",
        destination: `${backend}/api/:path*`,
      }] : [],
    };
  },
};

export default nextConfig;
