import type { NextConfig } from "next";

/**
 * `apps/api` (port 4000) sets the session cookie; the browser talks to
 * `apps/web` on port 3000. Without this rewrite those are two different
 * origins from the browser's point of view, so the cookie set by a login
 * response wouldn't be sent back automatically on subsequent same-site
 * requests without extra cross-site cookie configuration. This rewrite
 * makes `/api/*` requests from the browser same-origin (`localhost:3000`)
 * — Next.js proxies them server-side to `apps/api`, and the cookie flows
 * with zero special-casing on either side. See
 * `docs/hitos/06_dashboard_skeleton.md` for the end-to-end verification.
 */
const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_ORIGIN ?? "http://localhost:4000"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
