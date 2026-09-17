import { Router } from "express";
import { listPublicServices } from "../controllers/public-service.controller";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * `/api/public/tenants/:slug/services` — Hito 8, Fase 1: public,
 * unauthenticated read-only listing of a tenant's active `Service`s. Same
 * `resolvePublicTenant` guard as `public-tenant.routes.ts` (404 for an
 * unknown or deactivated `:slug`), no `authenticate`/`authorize`/
 * `platformAuth`. See `controllers/public-service.controller.ts` for the
 * exact DTO shape exposed.
 */
export const publicServiceRouter = Router();

publicServiceRouter.get("/api/public/tenants/:slug/services", resolvePublicTenant, listPublicServices);
