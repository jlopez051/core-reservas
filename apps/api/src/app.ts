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
 */
export function createApp(): Express {
  const app = express();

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

  app.use(errorHandler);

  return app;
}
