import cors from "cors";
import express, { type Express } from "express";
import { healthRouter } from "./routes/health.routes";
import { tenantRouter } from "./routes/tenant.routes";
import { resourceRouter } from "./routes/resource.routes";
import { serviceRouter } from "./routes/service.routes";
import { userRouter } from "./routes/user.routes";
import { bookingRouter } from "./routes/booking.routes";
import { authRouter } from "./routes/auth.routes";
import { operatorRouter } from "./routes/operator.routes";
import { publicTenantRouter } from "./routes/public-tenant.routes";
import { publicResourceRouter } from "./routes/public-resource.routes";
import { publicServiceRouter } from "./routes/public-service.routes";
import { publicBookingRouter } from "./routes/public-booking.routes";
import { errorHandler } from "./middleware/error-handler";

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
 * Hito 8, Fase 2 adds `publicBookingRouter` — the first public WRITE
 * endpoint (`POST /api/public/tenants/:slug/bookings`) — protected by a
 * new in-memory per-IP rate limiter (`middleware/public-booking-rate-limit.ts`).
 * That limiter keys its counters off `req.ip`, whose value depends
 * entirely on Express's `trust proxy` setting below — appsec finding F2
 * (`docs/hitos/appsec-review-hito8-fase2-public-booking-write.md`)
 * requires this to be set EXPLICITLY rather than left at Express's
 * implicit default, and documented with the reasoning for the value
 * chosen. `trust proxy: false` (the explicit default) is correct here:
 * every environment this repo currently runs in (`npm run dev:server`
 * locally, or the Docker Compose setup in `docker-compose.yml`, which only
 * runs Postgres — `apps/api` itself is not containerized or fronted by any
 * reverse proxy/load balancer yet) has `apps/api` receiving connections
 * directly, with no proxy in between. With `trust proxy: false`, Express
 * ignores `X-Forwarded-For` entirely and uses the raw socket address for
 * `req.ip` — a caller cannot spoof a fresh IP (and reset their own rate
 * limit) by sending an arbitrary `X-Forwarded-For` header. If a real
 * reverse proxy is ever placed in front of `apps/api` (e.g. in a future
 * production deployment), this MUST change to the exact number of proxy
 * hops (typically `1` for a single load balancer) — see
 * `apps/api/CLAUDE.md` for this same note kept alongside the rest of the
 * module's operational docs.
 */
export function createApp(): Express {
  const app = express();

  app.set("trust proxy", false);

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
  app.use(userRouter);
  app.use(bookingRouter);
  app.use(publicTenantRouter);
  app.use(publicResourceRouter);
  app.use(publicServiceRouter);
  app.use(publicBookingRouter);

  app.use(errorHandler);

  return app;
}
