import { Router } from "express";
import { getPublicTenant } from "../controllers/public-tenant.controller";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * `/api/public/tenants/:slug` — Hito 8, Fase 1: first read-only surface of
 * the public booking portal, addressed to anonymous end users (never
 * `Operator`s). Intentionally does NOT use `authenticate`/`authorize`
 * (Operator/JWT auth) nor `platformAuth` (`X-Platform-Key`) — this route is
 * meant to be public by design.
 *
 * A tenant is always addressed by `:slug` here, never its internal `id`
 * (see `middleware/resolve-public-tenant.ts` and
 * `controllers/public-tenant.controller.ts` for what is/isn't exposed).
 *
 * Fase 2 (creating a `Booking` from the public portal) is explicitly OUT OF
 * SCOPE for this router and requires a separate security review before
 * being added — do not add write routes here.
 */
export const publicTenantRouter = Router();

publicTenantRouter.get("/api/public/tenants/:slug", resolvePublicTenant, getPublicTenant);
