import cors from "cors";
import express, { type Express } from "express";
import { healthRouter } from "./routes/health.routes";
import { tenantRouter } from "./routes/tenant.routes";
import { resourceRouter } from "./routes/resource.routes";
import { serviceRouter } from "./routes/service.routes";
import { productRouter } from "./routes/product.routes";
import { userRouter } from "./routes/user.routes";
import { bookingRouter } from "./routes/booking.routes";
import { financeAnalyticsRouter } from "./routes/finance-analytics.routes";
import { crmRouter } from "./routes/crm.routes";
import { authRouter } from "./routes/auth.routes";
import { operatorRouter } from "./routes/operator.routes";
import { publicTenantRouter } from "./routes/public-tenant.routes";
import { publicResourceRouter } from "./routes/public-resource.routes";
import { publicServiceRouter } from "./routes/public-service.routes";
import { publicBookingRouter } from "./routes/public-booking.routes";
import { publicBookingLinkRouter } from "./routes/public-booking-link.routes";
import { publicAvailabilityRouter } from "./routes/public-availability.routes";
import { publicProductRouter } from "./routes/public-product.routes";
import { uploadRouter } from "./routes/upload.routes";
import { errorHandler } from "./middleware/error-handler";
import { securityHeaders } from "./middleware/security-headers";
import { parseTrustProxy } from "./config/security-config";

/**
 * Builds the Express application. Kept separate from `server.ts` so tests
 * can import the app without binding a port.
 *
 * Hito 5 scope: adds Operator authentication/authorization (JWT session
 * cookie + RBAC, see `middleware/authenticate.ts` / `authorize.ts`),
 * platform-key protection for `Tenant` management
 * (`middleware/platform-auth.ts`), and CORS (credentialed requests from
 * the future `apps/web` dashboard, still not built — Hito 6). No cookie
 * parsing library is added: the single session cookie is read by hand in
 * `utils/cookies.ts` (see `docs/hitos/05_auth_rbac.md` for the rationale).
 *
 * `cors` is registered before the routers so every route (including
 * `/health`) gets consistent CORS headers. `credentials: true` is required
 * for the browser to send/receive the `httpOnly` session cookie
 * cross-origin; `origin` is restricted to `DASHBOARD_ORIGIN` (default
 * `http://localhost:3000`) rather than left wide open, since credentialed
 * CORS with a wildcard origin is rejected by browsers anyway and would be
 * unsafe if it weren't.
 *
 * Hito 8, Fase 1 adds `/api/public/*` (`publicTenantRouter`/
 * `publicResourceRouter`/`publicServiceRouter`): read-only, intentionally
 * unauthenticated routes for the public booking portal (no
 * `authenticate`/`authorize`/`platformAuth`). `cors()` above is left
 * untouched here — the same-origin rewrite from `apps/web` will cover this
 * once Fase 3 (public frontend) exists.
 *
 * Hito 22a adds `publicBookingLinkRouter` (`/api/public/bookings/:token`, view
 * and cancel through the customer's signed link), with its own per-client
 * limiter (`middleware/public-booking-link-rate-limit.ts`), and
 * `publicAvailabilityRouter` (`GET /api/public/tenants/:slug/availability`, the
 * busy intervals of one resource on one day, `middleware/public-availability-rate-limit.ts`).
 *
 * Hito 23b adds `publicProductRouter` (`GET /api/public/tenants/:slug/products`, active products only,
 * gate 4.4 approved 2026-10-03) for the landing's products section and pages.
 *
 * Hito 8, Fase 2 adds `publicBookingRouter` — the first public WRITE
 * endpoint (`POST /api/public/tenants/:slug/bookings`) — protected by an
 * in-memory per-client rate limiter (`middleware/public-booking-rate-limit.ts`).
 * That limiter keys its counters off `req.ip`, whose value depends entirely on
 * Express's `trust proxy` setting below (appsec finding F2), which must
 * therefore be set EXPLICITLY, never left at Express's implicit default.
 *
 * Hito 12 M2 (finding S-1 of `docs/hitos/11a_pulido_developers.md`, gate 4.3
 * approved by the founder): the Hito 8 comment here claimed "no proxy in any
 * environment", which is false as soon as the portal is used through
 * `apps/web`: the browser calls `/api/...` on `apps/web` and `next.config.ts`
 * rewrites it to `apps/api`, so that rewrite IS a proxy. Measured on Next
 * 16.3.5 (`next dev` and `next start`): the rewrite does NOT add
 * `X-Forwarded-For` and passes a client-supplied one through unchanged. So
 * the real client IP reaches `apps/api` only if an edge proxy in front of Next
 * (nginx, Caddy, a cloud load balancer...) appends it.
 *
 * The value is therefore CONFIGURABLE through `TRUST_PROXY` (parsed by
 * `config/security-config.ts#parseTrustProxy`):
 * - unset / `0` / `false` (SAFE default): Express ignores `X-Forwarded-For`;
 *   `req.ip` is the socket peer, which no caller can forge. Behind the Next
 *   rewrite that peer is the Next server, so all portal clients share one
 *   rate-limit key (the S-1 symptom) — acceptable only for local dev.
 * - an integer (`1` for edge proxy -> Next -> API): `req.ip` is the
 *   `X-Forwarded-For` entry appended by the proxy `n` hops in front. Set it
 *   ONLY when (1) an edge proxy really appends the client IP and (2) the
 *   `apps/api` port is NOT reachable by anyone except that chain (private
 *   network / firewall). Otherwise a direct caller sends its own
 *   `X-Forwarded-For` and gets a fresh rate-limit key on every request.
 * `true` and address lists are rejected on purpose (they trust a
 * client-controlled header). See `apps/api/CLAUDE.md`.
 */
export function createApp(): Express {
  const app = express();

  app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY));
  app.disable("x-powered-by");
  // Hito 26a: security headers on every response (see middleware/security-headers.ts).
  app.use(securityHeaders(process.env.NODE_ENV === "production"));

  app.use(
    cors({
      origin: process.env.DASHBOARD_ORIGIN ?? "http://localhost:3000",
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(healthRouter);
  app.use(authRouter);
  app.use(operatorRouter);
  app.use(tenantRouter);
  app.use(resourceRouter);
  app.use(serviceRouter);
  app.use(productRouter);
  app.use(userRouter);
  app.use(bookingRouter);
  app.use(financeAnalyticsRouter);
  app.use(crmRouter);
  // Hito 25c: image uploads from the panel (authenticated, raw image body parsed only on that route).
  app.use(uploadRouter);
  app.use(publicTenantRouter);
  app.use(publicResourceRouter);
  app.use(publicServiceRouter);
  app.use(publicBookingRouter);
  app.use(publicBookingLinkRouter);
  app.use(publicAvailabilityRouter);
  app.use(publicProductRouter);

  app.use(errorHandler);

  return app;
}
