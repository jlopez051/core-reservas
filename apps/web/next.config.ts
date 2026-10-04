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
/**
 * Security headers on every page and asset (Hito 26a, gate 4.3 approved by the founder on 2026-10-04).
 * No `script-src`/`style-src` in the CSP: Next injects inline scripts and a strict script policy needs nonces on
 * every page; the directives below block plugins, `<base>` hijacking, off-site form posts and framing (the panel
 * and the business websites cannot be shown inside another site's iframe). HSTS only in production (HTTPS).
 */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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
