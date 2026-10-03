import { Router } from "express";
import { listPublicProducts } from "../controllers/public-product.controller";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * `/api/public/tenants/:slug/products` — Hito 23b: public, unauthenticated read-only listing of a tenant's
 * active `Product`s for its landing. Same `resolvePublicTenant` guard as the other public routes, no
 * `authenticate`/`authorize`. See `controllers/public-product.controller.ts` for the exact DTO.
 */
export const publicProductRouter = Router();

publicProductRouter.get("/api/public/tenants/:slug/products", resolvePublicTenant, listPublicProducts);
