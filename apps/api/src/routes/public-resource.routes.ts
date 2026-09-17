import { Router } from "express";
import { listPublicResources } from "../controllers/public-resource.controller";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * `/api/public/tenants/:slug/resources` — Hito 8, Fase 1: public,
 * unauthenticated read-only listing of a tenant's active `Resource`s. Same
 * `resolvePublicTenant` guard as `public-tenant.routes.ts` (404 for an
 * unknown or deactivated `:slug`), no `authenticate`/`authorize`/
 * `platformAuth`. See `controllers/public-resource.controller.ts` for the
 * exact DTO shape exposed.
 */
export const publicResourceRouter = Router();

publicResourceRouter.get("/api/public/tenants/:slug/resources", resolvePublicTenant, listPublicResources);
